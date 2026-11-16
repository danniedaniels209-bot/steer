# Inbound Email Worker

Nonvisual Cloudflare Email Worker relay for STEER. Setup, server configuration, authentication and delivery limits are in [INBOUND-EMAIL.md](../../docs/INBOUND-EMAIL.md).

Set `STEER_INBOUND_URL` to your HTTPS `/hooks/inbound/email` endpoint and `STEER_INBOUND_RELAY_SECRET` as a worker secret. Route only the receiving domain's private STEER addresses to the worker. The server separately needs `STEER_INBOUND_DOMAIN`, the same relay secret, and its persistent Fernet `STEER_SECRET_KEY`.

No package install is needed. Export `worker.mjs` as the worker entrypoint; deployment and DNS configuration are operator steps. It signs the exact raw MIME and SMTP envelope, bounds memory, disables HTTP redirects, uses a 25-second timeout and reports failures without logging email contents. No automatic HTTP retry or outgoing email is included.

Run `node --test worker.test.mjs` for the offline relay contract tests.
