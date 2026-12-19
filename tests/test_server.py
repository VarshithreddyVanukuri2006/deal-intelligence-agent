import io
import json
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch
from urllib.error import HTTPError

import server


class FakeResponse:
    def __init__(self, payload):
        self.payload = json.dumps(payload).encode("utf-8")

    def __enter__(self):
        return self

    def __exit__(self, *_args):
        return False

    def read(self):
        return self.payload


class HindsightTests(unittest.TestCase):
    def setUp(self):
        self.client = server.HindsightClient(
            "http://127.0.0.1:8888",
            "test-bank",
            "fake-token",
        )

    @patch("server.urlopen")
    def test_retain_posts_only_the_deal_context_to_the_configured_bank(self, fake_urlopen):
        fake_urlopen.return_value = FakeResponse({"id": "memory-1"})
        deal = {
            "id": "deal-1",
            "deal_name": "Example opportunity",
            "stage": "Evaluation",
            "stakeholder": "Operations",
            "objection": "Timing",
            "competitor": "",
            "pricing": "",
            "response": "Offer a scoped pilot",
            "outcome": "",
        }

        result = self.client.retain(deal)

        self.assertEqual(result, {"id": "memory-1"})
        request = fake_urlopen.call_args.args[0]
        self.assertEqual(
            request.full_url,
            "http://127.0.0.1:8888/v1/default/banks/test-bank/memories",
        )
        self.assertEqual(request.get_header("Authorization"), "Bearer fake-token")
        payload = json.loads(request.data)
        self.assertEqual(
            payload,
            {
                "items": [
                    {
                        "content": (
                            "Deal Name: Example opportunity\n"
                            "Stage: Evaluation\n"
                            "Stakeholder: Operations\n"
                            "Objection: Timing\n"
                            "Competitor: Not recorded\n"
                            "Pricing: Not recorded\n"
                            "Response: Offer a scoped pilot\n"
                            "Outcome: Not recorded"
                        )
                    }
                ]
            },
        )

    @patch("server.urlopen")
    def test_reflect_sends_the_question_and_returns_fake_hindsight_result(self, fake_urlopen):
        fake_urlopen.return_value = FakeResponse({"text": "No verified pattern found."})

        result = self.client.reflect("What worked?")

        self.assertEqual(result, {"text": "No verified pattern found."})
        request = fake_urlopen.call_args.args[0]
        self.assertTrue(request.full_url.endswith("/v1/default/banks/test-bank/reflect"))
        self.assertEqual(json.loads(request.data), {"query": "What worked?"})

    def test_missing_configuration_fails_explicitly_without_network_access(self):
        client = server.HindsightClient("", "", "")
        with self.assertRaisesRegex(server.HindsightError, "not configured"):
            client.reflect("What worked?")

    def test_api_key_is_not_sent_over_non_local_http(self):
        client = server.HindsightClient("http://example.test", "bank", "token")
        with self.assertRaisesRegex(server.HindsightError, "Use HTTPS"):
            client.reflect("Question")

    @patch("server.urlopen")
    def test_http_errors_are_reported(self, fake_urlopen):
        fake_urlopen.side_effect = HTTPError(
            "http://127.0.0.1:8888",
            503,
            "Unavailable",
            {},
            io.BytesIO(b"service unavailable"),
        )
        with self.assertRaisesRegex(server.HindsightError, "HTTP 503"):
            self.client.reflect("Question")


class DealStoreTests(unittest.TestCase):
    def test_saves_updates_and_deletes_locally(self):
        with tempfile.TemporaryDirectory() as directory:
            store = server.DealStore(Path(directory) / "nested" / "deals.json")
            deal = server._clean_deal({"deal_name": "Local test"})
            store.save(deal)
            self.assertEqual(store.list()[0]["id"], deal["id"])

            updated = server._clean_deal({"deal_name": "Updated"}, deal)
            store.save(updated)
            self.assertEqual(len(store.list()), 1)
            self.assertEqual(store.list()[0]["deal_name"], "Updated")
            self.assertTrue(store.delete(deal["id"]))
            self.assertEqual(store.list(), [])

    def test_deal_validation_requires_name_and_text_fields(self):
        with self.assertRaisesRegex(ValueError, "Deal name is required"):
            server._clean_deal({"deal_name": " "})
        with self.assertRaisesRegex(ValueError, "must be text"):
            server._clean_deal({"deal_name": "Valid", "pricing": 123})


if __name__ == "__main__":
    unittest.main()
