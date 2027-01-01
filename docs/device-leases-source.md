# Device lease foundation

> 2026-12-31: the product rule is now one device per account for every plan. It is enforced by
> `hooks/useSingleScreen.ts` (the newest device wins), not by the lease service described below, which stays unused.

Source implemented; verification deferred by user.

`lib/server/device-leases.ts` provides an internal RTDB transaction boundary under
the existing server-only monetization namespace. It reads fresh account entitlement,
counts browser identities rather than tabs, expires stale tabs after 90 seconds,
renews the same identity without consuming another device, and deterministically
retains earliest active admissions on downgrade. Release closes only the named tab
and retains a 90-second tombstone. Renewal cannot create a missing/expired lease.
Start requires a verified server-issued admission timestamp no more than 90 seconds
old; close-before-start ordering is retained for that entire admission lifetime.
Use a new server-issued tab admission for an explicit restart, not for each heartbeat.
Transaction retries use fresh time so an expired admission cannot pass after a wait.

No product quotas are supplied. `CINEMIND_DEVICE_LIMITS` must be a JSON object with
positive integer normal/premium/ultra values in increasing order. Missing config
returns disabled without reading or writing lease state. No environment was changed.

This service is intentionally NOT exposed as a public claim endpoint and is NOT
connected to watch access yet. It requires a verified server-issued browser identity;
a raw request body or localStorage ID is insufficient. Before enabling enforcement:

- Establish same-browser identity shared across tabs, including first-load races,
  account switching, private browsing and cookie expiry.
- Integrate claims/renewal/release with both solo watch access and socket playback.
- Stop or deny playback when renewal fails; analytics collection is not enforcement.
- Issue and verify signed per-tab admission claims (UID, browser, tab, issuedAt).
  The internal timestamp parameter is trusted-server-only, never request-body data.
  Wire renewal separately from start; reconnect after expiry needs a fresh admission.
- Verify the implemented close tombstones under delayed start/renewal, retries,
  refresh and downgrade. Closed entries do not consume product device slots.
- Add own-account session management UI and account-deletion cleanup.
- Resolve product quotas and verify RTDB concurrency, downgrade and all entrypoints.

The capability remains null and the product must not advertise active device limits.
