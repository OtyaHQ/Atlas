# Historical Atlas Android staff-client foundation

**Not Otya Client. Not a current public release target.** Atlas Web is the private staff and management website. The customer Android app is maintained in OEnd at `apps/otya-client`. The Otya public website is informational and hosts approved Otya Client downloads only.

This historical Flutter source is retained for reference, regression verification and safe migration. Do not publish it, reuse its staff privileges for customers, or treat it as a competing Atlas Web implementation. OWeb is consolidated in OEnd at `apps/oweb`; older Opoint names below are compatibility identifiers only. Company authorization, financial records and migration history remain intact.

## Historical implementation context

The Opoint product has one business system and two primary clients:
- **Opoint Android** — this Flutter project, for phones and Android tablets.
- **Atlas Web** — the canonical browser client, maintained in `OtyaHQ/OEnd` at `apps/oweb`. The public corporate website remains on OEnd, and public developer documentation remains on OHub.

Both clients use the same Opoint API and server-authoritative business rules. Do not build or publish a second competing Flutter Web workspace. The Flutter Web target is not the official browser product; browser sign-in remains disabled until its host-only session boundary is reviewed. Keep the Android release path independent from OWeb deployments.

## Product and security boundaries

- App origin (current Otya-operated profile): `https://opoint.otya.site`.
- Atlas Web source: `https://github.com/OtyaHQ/OEnd/tree/main/apps/oweb`.
- API gateway: `https://api.otya.site/v1/opoint`.
- Otya ID authenticates the person for the existing Otya-operated profile. Opoint independently authorizes company membership, branch scope, workforce roles and financial permissions.
- A public Otya ID does not grant business access. Users without active membership receive an invitation/onboarding state.
- Do not put Cloudflare Access in front of the normal company workspace; external customer staff are not members of the Otya Cloudflare account.
- Android stores OID-issued tokens in Android Keystore-backed secure storage; logout revokes the OID refresh session when reachable.
- Android sign-in loads `/v1/me` and `/v1/me/pending-memberships`; no membership means no company workspace.
- No financial rules or authoritative balances are implemented in client code.

## Current status

Android signs in through the canonical OID API at `https://api.otya.site/v1/auth` using the public `3id#####` identifier (with legacy `2IS########` compatibility), stores access/refresh tokens with Android secure storage, and loads active and pending company memberships from the Opoint API. This is the same OID account used by Omy; only Opoint membership grants company access. Users with no active membership see a safe invitation/onboarding state and can redeem the 64-character email-bound invitation code. Redemption creates a pending membership; only a company Owner/Admin activation grants access.

OWeb is being developed separately as the canonical browser experience for the existing company-only Otya ecosystem profile; customer-owned installations are retired. It must use Opoint's versioned APIs and a host-only HttpOnly session/BFF; it must not store long-lived tokens in localStorage or IndexedDB. Live business screens, full offline persistence, complete provider workflows and the final retail peripheral/POS workflows remain separate delivery work. Do not deploy this foundation as a production portal.

## Offline retail direction

The historical customer-owned deployment direction is retired. For Otya's own future physical server, the company-only Atlas deployment may run the Opoint API and database on a local computer or small store server. The Android app connects to that server over the store LAN. OWeb can be served from that local host and used from a browser on the same LAN.

The Android client must not treat a locally queued draft as a completed financial posting. It needs idempotent outbox records, visible pending/unknown status, safe replay and server-authoritative reconciliation. Provider-dependent mobile-money, airtime, bill-payment, email and remote OTP operations cannot be reported as settled without the external provider's authoritative result.

Offline local retail workflows and synchronization are not complete in this branch. See `docs/LOCAL_OFFLINE_RETAIL_ARCHITECTURE.md`.

## Development

Use Flutter 3.50.0 (Dart 3.14) for reproducible Android builds.

```sh
cd apps/client
flutter create --project-name=opoint --org=com.otya --platforms=android .
flutter pub get
dart format lib test
flutter analyze
flutter test
flutter build apk --debug
```

The Android runner directory must be generated/reviewed and committed after package identifiers, signing configuration, native permissions and release workflows have been checked.

## Opoint-only phone verification

The Opoint Android workspace may show optional phone verification in **Settings** only when the Opoint API reports `phoneVerificationEnabled: true`. The user must already be signed in with an active company membership. The app sends a user-initiated request to Opoint's product route and accepts the `A1234` verification code there.

This is not phone sign-in, Otya ID recovery or a shared account feature. Omy Play remains email-based and has no SMS flow. The production feature flag remains off until the OID schema, dedicated service binding, provider approval and staging acceptance are complete.
