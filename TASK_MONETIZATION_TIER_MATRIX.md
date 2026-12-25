# CineMind Monetization Tier Matrix

Last updated: 2026-09-23
Current branch: codex/fix-watch-access-cinema-characters
Current commit: 1633339cf34492718ac1b1de80c2860cd07fbf8a

Tracking roadmap CinePass / Plus / Ultra. Source thực tế và bằng chứng verification được ưu tiên khi tracking cũ lệch.
Previous session 2026-09-22: reconcile iterations 5–7 + Governance, targeted fixes/coverage, and ULTRA-P3 Schedule Movie Night implementation with local checks.
Current iteration: Intelligence source implementation only. No tests, test changes, build, typecheck, lint, browser, dev server, deployment or live-data operations. Historical checks below do not verify this iteration.
Historical scope iteration 1: Phase 0–2 đã hoàn thành phần triển khai.
Scope iteration 2: PLUS-P1 Personalized Home/recommendation theo tier đã triển khai và kiểm tra local.
Verification iteration 2: chỉ chạy sau khi hoàn thành toàn bộ implementation của lượt này; không test/typecheck/build giữa chừng theo yêu cầu mới.

Status: [x] DONE; [~] PARTIAL; [ ] TODO; [!] BLOCKED; [-] NOT PLANNED.
DONE yêu cầu UI nếu cần, enforcement server/API/socket, relevant checks pass, compatibility và file evidence. Code tồn tại không đồng nghĩa production-ready.

## Product positioning

### Intelligence iteration 2026-09-23 — source handoff
- [~] PARTIAL — source implemented; verification deferred by user. Recommendation tier-v2 separates scoring/diversity/exploration, expands paid candidate retrieval by two bounded generic catalog pages without sending private signals, adds Ultra time-band affinity after 3 titles/60 minutes in the matching 30-day context and a decaying recent-title penalty. Free baseline remains; consent and entitlement are rechecked after catalog retrieval.
- Recommendation files: lib/recommendation-ranking.ts; lib/personalization.ts; lib/server/personalization.ts; lib/server/personalization-features.ts; lib/server/recommendation-candidates.ts. Remaining: full scoring adapter integration, richer library/rating evidence, relevance evaluation, metadata provenance and broader candidate retrieval. Deterministic rules only; no model/provider claim.
- [~] PARTIAL — source implemented; verification deferred by user. Discovery now rejects invalid runtime/year ranges instead of dropping the constraint, supports exact/before/after/since/year-range constraints and checks actual candidate year. Files: lib/discovery.ts; lib/server/discovery.ts. Remaining: similar-title intent, explicit recent-history exclusions, model adapter and broader multi-constraint handling.
- [~] PARTIAL — source implemented; verification deferred by user. Movie DNA advanced now requires its own recent sample (3 titles/60 minutes in 30 days), shows insufficient-data state and explains rising genre ranks without claiming psychological/taste causality. Fresh entitlement controls final projection. Files: lib/movie-dna.ts; lib/server/movie-dna.ts; lib/server/personalization-features.ts; components/account/MovieDnaPanel.tsx. Remaining: type split, actual metadata runtime, trends/diversity and viewing analytics.
- Priorities 4–10 have source slices documented below, not complete products. Device quotas/full enforcement, recap sharing and full telemetry integration remain open. Prices, payment providers and fulfillment unchanged.
- No new verification has run, no tests created/modified. Existing dirty work preserved. DONE count is unchanged at 13/40 (32.5%); new source work is PARTIAL and is not a verified completion percentage.

### CinePass
> Discover & enjoy CineMind.

Discover & participate. Free dùng được catalog, profile, history, watchlist, favorite, reviews, community, friends/follow và join Watch Party. Không khóa retention/social nền tảng.

### Plus
> CineMind understands you.

Intelligence + personalization + social hosting. Target: Personalized Home, recommendations, Movie DNA, mood/NL discovery, Smart Lists, Taste Match, Movie Night, shared lists/voting, host Watch Party và standard Cinema. Roadmap không được quảng cáo như đã phát hành.

### Ultra
> Your own premium cinema.

Premium experience + identity + hosting. Target: VIP character/seats/nameplate, voice, 36 members, room modes/themes, co-host, moderation, schedule, Guest Pass, remote và share card. Phân biệt trực quan có kiểm chứng entitlement thật, không suy từ seat.

## Capability Matrix

| Capability | CinePass | CinePass Plus | CinePass Ultra |
| --- | --- | --- | --- |
| Catalog / Search | Full | Full | Full |
| Movie Detail | Full | Full | Full |
| Watchlist / Favorite | Full | Full | Full |
| Continue Watching | Full | Full | Full |
| History | Full | Full | Full |
| Profile | Full | Full | Full |
| Community Feed | Full | Full | Full |
| Follow / Friends | Full | Full | Full |
| Reviews / Likes / Replies | Full | Full | Full |
| Join Watch Party | Yes | Yes | Yes |
| Create Watch Party | No | Yes | Yes |
| Watch Party access mode | Join only | Link room | Public + Link + Password |
| Watch Party max members | — | 8 | 36 |
| Chat | Join policy/basic | Full | Full |
| Reactions | Basic | Full | Premium/Animated later |
| Voice Chat | No | No | Yes |
| Cinema 3D | Standard participation | Standard+ | Premium / VIP |
| Cinema character | Basic | Basic | VIP |
| VIP seats | No | No | Yes |
| Room themes | Default | Selected themes | All themes |
| Personalized Home | Basic/general | Full | Full/advanced |
| Recommendation | Basic | Personalized | Deep personalized |
| Natural-language movie search | Trial/basic | Full | Unlimited/advanced |
| Movie DNA | Preview/basic | Full | Advanced |
| Viewing Analytics | Basic | Full | Advanced |
| Smart Lists | No | Yes | Yes |
| Taste Match | Basic | Advanced | Advanced |
| Movie Night Match | Join/basic | Host | Host+ |
| Shared Watchlist | View/join | Create | Create + advanced |
| Group movie voting | Join | Host | Host+ |
| Share Card | Basic | Premium themes | Premium/Ultra themes |
| Remote Control | No | Basic | Full |
| Schedule Movie Night | No | No | Yes |
| Co-host | No | No | Yes |
| Host moderation | No | Basic | Advanced |
| Guest Pass | No | No | Yes |
| Simultaneous devices | Basic | More | Highest |
| Ads | Standard | Reduced/none depending current policy | None |
| Membership badge | CinePass | Plus | Ultra |
| Upgrade identity inside Cinema | No | Some Plus identity | Full VIP identity |

## Existing Architecture Audit

Audit source hiện tại (không lấy tài liệu cũ làm chân lý):
- Existing: catalog/detail/search; UID-owned watchlist/history/profile; social API/feed/reviews/friends; server-authoritative entitlement, versioned prices, orders/fulfillment, affiliate.
- Existing: Watch Party HTTP/socket auth, modes, Plus 8/Ultra 36; Cinema 32 regular + 4 VIP, entitlement-based character, seat store, LiveKit mic grant/revocation.
- Before → fixed: Next/socket từng có hai bảng quyền; quota/VIP hardcoded. Nay cùng runtime. Normal chat/reactions trước bị chặn, nay mở basic theo target.
- Share Card: studio + SVG/sharp renderer, context own-UID đã có nhưng gate toàn bộ Ultra. Đổi signature/free, noir/Plus, premiere/Ultra; server check theme, thống kê opt-in.
- Remote: có pairing + command handlers/test nhưng chưa gate entitlement, không tìm thấy handset/pairing UI trong app/components/hooks. Bổ sung enforcement, vẫn PARTIAL; không xây mới UI/episode/moderation.
- Audit ban đầu: Personalized Home/recommendation có thuật toán và cold-start dùng chung mọi gói. Iteration 2 đã thêm server-tiered ranking/consent/feedback; giữ baseline miễn phí. Taste Match vẫn basic, không gắn nhãn heuristic thành AI.
- Iteration 5–6 đã bổ sung NL discovery rule-based và Movie Night/shared list/group vote foundation (chưa chạy verification theo yêu cầu mới). Schedule source added 2026-09-22; device quotas intentionally unset; co-host/moderation/Guest Pass đã có source, chưa verification. Movie DNA và Smart Lists trong thư viện đã triển khai ở iteration 3–4.
- Iteration 7 đã thêm 6 Room Themes theo palette (chưa kiểm chứng runtime); reaction vẫn basic; Plus visual identity riêng còn thiếu.
- Admin trước đây chủ yếu price/version; thêm 40-row capability overview chỉ đọc. Core social không thêm paywall.
- Scope verification: baseline 6 files/27 Vitest tests + 36 socket tests PASS. Full typecheck lần đầu phát hiện inferred literal capacity, một lỗi narrow status ở Admin Users trước đó, và nested worktrees bị include; đã sửa và rerun PASS.

## Current Implementation Status

| Feature | CinePass | Plus | Ultra | Current status | Frontend | Server enforce | Admin visible | Tests | Priority | Files | Notes |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Catalog / Search | Full | Full | Full | [x] DONE | Có baseline | Public; không paywall | Có, read-only | catalog; search-autocomplete | P0 | lib/catalog.ts; components/search/SearchAutocomplete.tsx | Full giữ nguyên; local regression pass. |
| Movie Detail | Full | Full | Full | [x] DONE | Có baseline | Public detail + own-UID watch-access | Có, read-only | movie-watch-access; watch-access-server | P0 | components/pages/MovieDetailPage.tsx; lib/server/monetization.ts | Không khóa detail; quota server 3 phim/5 tập giữ nguyên. |
| Watchlist / Favorite | Full | Full | Full | [~] PARTIAL | Có baseline | Firebase UID rules, không tier gate | Có, read-only | account-bootstrap (không phải full rules UAT) | P0 | hooks/useAccount.ts; lib/account-service.ts; firebase-database.rules.json | Existing đầy đủ; chưa chạy Firebase emulator/rules + live CRUD cho iteration. |
| Continue Watching | Full | Full | Full | [~] PARTIAL | Có baseline | UID progress; không tier gate | Có, read-only | analytics; account-bootstrap (partial) | P0 | hooks/useWatchProgress.ts; hooks/useAccount.ts; components/pages/HomePage.tsx | Giữ existing; chưa UAT tiến độ liên thiết bị. |
| History | Full | Full | Full | [~] PARTIAL | Có baseline | UID history; không tier gate | Có, read-only | analytics; account-bootstrap (partial) | P0 | hooks/useAccount.ts; lib/account-service.ts | Existing, không thêm paywall; chưa full history CRUD/rules UAT. |
| Profile | Full | Full | Full | [~] PARTIAL | Có baseline | Own UID API; public profile boundary | Có, read-only | profile-share-card; share-card-context | P0 | lib/server/profile.ts; app/api/me/profile/route.ts | Existing đầy đủ, verified-member policy giữ nguyên; chưa live media/CRUD UAT. |
| Community Feed | Full | Full | Full | [~] PARTIAL | Có baseline | Community API visibility | Có, read-only | Chưa có social E2E | P0 | lib/server/community.ts; app/api/community/feed/route.ts | Giữ nguyên free; cần integration/rules verification. |
| Follow / Friends | Full | Full | Full | [~] PARTIAL | Có baseline | Authenticated UID social API | Có, read-only | Chưa có social E2E | P0 | lib/server/community.ts; app/api/community/follow/[targetUid]/route.ts; socket-server/social-core.js | Existing free; advanced social không bật. |
| Reviews / Likes / Replies | Full | Full | Full | [~] PARTIAL | Có baseline | Authenticated UID social API | Có, read-only | Chưa có social E2E | P0 | lib/server/community.ts; app/api/community/reviews | Existing free; chưa xác minh toàn bộ interactions trong iteration. |
| Join Watch Party | Yes | Yes | Yes | [x] DONE | Có baseline | Firebase auth, room password, quota transaction | Có, read-only | watch-access-server; socket watch-party-core; plan-capabilities | P0 | socket-server/server.js; hooks/useWatchParty.ts; components/pages/WatchPartyPage.tsx | Mọi tier được tham gia; không bypass password/quota bằng client plan; live deployment UAT riêng. |
| Create Watch Party | No | Yes | Yes | [x] DONE | Có baseline | HTTP getAccountPlan → canCreateRoom | Có, read-only | monetization; plan-capabilities; socket watch-party-core | P0 | socket-server/server.js; components/ui/CreateWatchPartyDialog.tsx; socket-server/plan-capabilities.mjs | Server kiểm tra owner UID, không nhận client plan; free CTA /pricing. |
| Watch Party access mode | Join only | Link room | Public + Link + Password | [x] DONE | Có baseline | HTTP allowed modes; password hash | Có, read-only | monetization; plan-capabilities; socket watch-party-core | P0 | socket-server/server.js; socket-server/watch-party-core.js; components/ui/CreateWatchPartyDialog.tsx | Plus link_only; Ultra public/link_only/password; không đổi hashing. |
| Watch Party max members | — | 8 | 36 | [x] DONE | Có baseline | HTTP roomMemberLimit, server-derived snapshot | Có, read-only | monetization; plan-capabilities; socket watch-party-core/cinema-seats | P0 | socket-server/server.js; socket-server/plan-capabilities.mjs; lib/cinema-layout.ts | Plus 8/Ultra 36; configured infrastructure cap có thể thấp hơn; concurrency/live UAT riêng. |
| Chat | Join policy/basic | Full | Full | [x] DONE | Có baseline | Socket fresh plan, member, payload/rate limit | Có, read-only | plan-capabilities; socket watch-party-core | P0 | socket-server/server.js; components/pages/WatchPartyPage.tsx | Basic chat mở cho normal theo matrix; không thay moderation policy. |
| Reactions | Basic | Full | Premium/Animated later | [~] PARTIAL | Có baseline | Socket allowlist + fresh plan + rate limit | Có, read-only | plan-capabilities; socket watch-party-core | P1 | socket-server/server.js; components/pages/WatchPartyPage.tsx | Source implemented; verification deferred by user. See Intelligence follow-through below for current source scope and remaining gaps. Historical checks do not cover this iteration. |
| Voice Chat | No | No | Yes | [~] PARTIAL | Có baseline | Socket + LiveKit; fresh plan + VIP seat + host enable; revoke watcher | Có, read-only | socket voice grant/seat tests PASS; LiveKit UAT chưa chạy | P0 | socket-server/server.js; hooks/useWatchPartyVoice.ts; components/pages/WatchPartyPage.tsx | Ultra publish mic; các gói khác nghe theo room policy. Cần provider audio/revoke UAT. |
| Cinema 3D | Standard participation | Standard+ | Premium / VIP | [~] PARTIAL | Có baseline | Room auth + seat store + sync | Có, read-only | cinema-room-character; cinema-character-sync; socket seat/character | P0 | components/cinema/CinemaRoom.tsx; components/cinema/CinemaScene.tsx; socket-server/server.js | Existing standard participation/VIP; chưa GPU/mobile + live multi-viewer UAT. |
| Cinema character | Basic | Basic | VIP | [x] DONE | Có baseline | Trusted room plan → characterForPlan | Có, read-only | cinema-character; cinema-character-sync; cinema-room-character; socket cinema-characters | P0 | lib/cinema-character.ts; components/cinema/useRoomCharacter.ts; socket-server/cinema-characters.js | Basic normal/Plus; VIP Ultra; user gender preference không cấp VIP, không suy plan từ seat. |
| VIP seats | No | No | Yes | [x] DONE | Có baseline | Fresh entitlement + atomic seat store | Có, read-only | socket cinema-seats; cinema-room-character; plan-capabilities | P0 | socket-server/cinema-seats.js; socket-server/server.js; components/cinema/CinemaRoom.tsx | Ultra-only claim; downgrade renew releases VIP; 32 thường + 4 VIP. |
| Room themes | Default | Default/Classic/Midnight | All 6 | [~] PARTIAL | Cinema More picker + in-place Three.js palettes | Owner UID/fresh tier/socket; separate Redis CAS/TTL; resync downgrade fallback | Có, read-only | 5 theme socket + 3 picker UI tests PASS | P1 | socket-server/cinema-theme-catalog.mjs; socket-server/cinema-themes.js; hooks/useCinemaTheme.ts; components/cinema/CinemaThemePicker.tsx; components/cinema/cinema-architecture.ts | Source implemented; preserves selected preference on downgrade. GPU/device/Redis UAT NOT RUN; local verification recorded below. |
| Personalized Home | Basic/general | Full | Full/advanced | [x] DONE | Tier-aware, reason/hide, loading/error/empty | requireUser + server entitlement mỗi request + consent | Có, read-only | recommendation-ranking/server/route; personalized-home; personalization-index; typecheck/build PASS | P1 | components/sections/PersonalizedMovieSection.tsx; lib/server/personalization.ts; lib/recommendation-ranking.ts | Free baseline; Plus profile/library; Ultra recent/diversity. Desktop/mobile fixture PASS; live relevance/UAT chưa xác minh. |
| Recommendation | Basic | Personalized | Deep personalized | [~] PARTIAL | Tiered + lý do + phản hồi | Auth UID; server policy; no client tier; opt-out skips private signals | Có, read-only | recommendation-ranking/server/route; personalized-home; personalization-index PASS | P1 | lib/recommendation-ranking.ts; lib/server/personalization-features.ts; lib/server/personalization-signals.ts; lib/server/personalization.ts | Source implemented; verification deferred by user. See Intelligence follow-through below for current source scope and remaining gaps. Historical checks do not cover this iteration. |
| Natural-language movie search | Basic intent | Intent + permitted taste | Recent taste | [~] PARTIAL | /ai-recommender form, shortlist, explanations | Own UID, fresh tier/consent, rate/body/retrieval limits | Có, read-only | Local unit tests PASS 2026-09-22; live UAT NOT RUN | P1 | lib/discovery.ts; lib/server/discovery.ts; app/api/me/discovery; components/discovery/NaturalLanguageDiscovery.tsx | Source implemented; verification deferred by user. See Intelligence follow-through below for current source scope and remaining gaps. Historical checks do not cover this iteration. |
| Movie DNA | Preview/basic | Full | Advanced | [~] PARTIAL | Account movies preview/full/advanced | Own UID + fresh entitlement + consent | Có, read-only | 226 web / 40 socket suite; typecheck/build PASS ở iteration 3 | P1 | lib/movie-dna.ts; lib/server/movie-dna.ts; components/account/MovieDnaPanel.tsx | Source implemented; verification deferred by user. See Intelligence follow-through below for current source scope and remaining gaps. Historical checks do not cover this iteration. |
| Viewing Analytics | Basic | Full | Advanced | [~] PARTIAL | Có baseline | Own-UID analytics API/context | Có, read-only | analytics; share-card-context | P1 | app/api/me/analytics-summary/route.ts; lib/server/profile.ts | Source implemented; verification deferred by user. See Intelligence follow-through below for current source scope and remaining gaps. Historical checks do not cover this iteration. |
| Smart Lists | No | Yes | Yes | [~] PARTIAL | Custom list + rule editor/results | Own UID, entitlement, transactions, private rules | Có, read-only | 262 web/40 socket; typecheck/build/tokens/desktop-mobile fixture PASS | P1 | lib/movie-lists.ts; lib/server/movie-lists.ts; app/api/me/lists; components/account/MovieListsPanel.tsx | Library-based foundation có; review độc lập và live Firebase UAT còn chờ. |
| Taste Match | Basic | Advanced | Advanced | [~] PARTIAL | Có baseline | Community public preference scope | Có, read-only | Source audit; advanced tests chưa có | P1 | lib/server/community.ts | Source implemented; verification deferred by user. See Intelligence follow-through below for current source scope and remaining gaps. Historical checks do not cover this iteration. |
| Movie Night Match | Join/vote | Host 8 | Host 36 | [~] PARTIAL | /movie-nights hub, private board, Watch Party CTA | Owner tier, mutual friendship/block/privacy, invite acceptance, membership | Có, read-only | Local unit tests PASS 2026-09-22; live UAT NOT RUN | P1 | lib/server/movie-nights.ts; components/movie-nights; app/movie-nights | Source implemented; verification deferred by user. See Intelligence follow-through below for current source scope and remaining gaps. Historical checks do not cover this iteration. |
| Shared Watchlist | Join/contribute | Create | Create 36-member group | [~] PARTIAL | Shared-list mode, film proposals, owner remove | Server-only board, canonical metadata, phase/revision/quota | Có, read-only | Local unit tests PASS 2026-09-22; live UAT NOT RUN | P1 | lib/movie-night.ts; lib/server/movie-nights.ts; components/movie-nights/NightPlanning.tsx | 20 candidates/round, 20 owned boards; technical bounds, không tự copy library; advanced workflow còn roadmap. |
| Group movie voting | Vote | Host | Host | [~] PARTIAL | Want/skip, aggregates, explicit winner confirmation | Own votes, current round, transactional CAS, top-result enforcement | Có, read-only | Local unit tests PASS 2026-09-22; live UAT NOT RUN | P1 | lib/movie-night.ts; lib/server/movie-nights.ts; components/movie-nights/NightVoting.tsx | Most approvals then fewest rejections; host breaks ties; no other member vote maps in DTO. |
| Share Card | Basic | Premium themes | Premium/Ultra themes | [x] DONE | Có baseline | Verified own-UID API + server theme allowlist trước fetch/raster | Có, read-only | share-card-capabilities; share-card-builder-capabilities; share-card-context; share-card-artwork | P0 | lib/server/share-card.ts; lib/server/profile.ts; components/account/ShareCardBuilder.tsx; socket-server/plan-capabilities.mjs | Signature free, Noir Plus, Premiere Ultra; fields mặc định chỉ plan; stats/posters opt-in; raw uid/plan không cấp quyền. |
| Remote Control | No | Pair/basic + previous/next series | Plus + volume/mute | [~] PARTIAL | /remote handset; pairing in Watch Party/Cinema; actual player adapter | Same-account one-use code; signed screen binding; remote event allowlist; fresh entitlement and playback authority per command; existing episode handler | Có, read-only | New/updated tests source only; NOT RUN by current user instruction | P1 | components/remote; hooks/useRemote{Handset,Screen,Player}.ts; socket-server/remote-handlers.js; socket-server/server.js | Source implemented, not verified. Fullscreen needs gesture on screen; no new moderation/reaction/room commands. Reconnect/device/Redis UAT pending. |
| Schedule Movie Night | No | No | Yes | [~] PARTIAL | Inline schedule/reschedule/cancel/due activation | Ultra owner entitlement; board CAS; token-bound durable notification jobs | Có, read-only | movie-night-server + schedule-panel PASS; full checks in progress | P1 | lib/server/movie-night-schedule.ts; components/movie-nights/NightSchedulePanel.tsx; app/api/cron/movie-nights/route.ts | Existing invite and Watch Party handoff; no auto-room or participant upgrade. Cron/index/live UAT NOT RUN. |
| Co-host | No | No | Yes | [~] PARTIAL | RoomManagementPanel + useRoomGovernance | Fresh owner entitlement + scopes + Redis CAS; socket middleware | Có, read-only | 8 governance + 2 management UI tests PASS | P1/P2 | socket-server/room-governance.js; socket-server/server.js; components/cinema/RoomManagementPanel.tsx | Local checks pass; Redis/LiveKit/live integration UAT NOT RUN. Guest Pass bounded to room and VIP cosmetics/seats, never account entitlement. |
| Host moderation | No | Basic | Advanced | [~] PARTIAL | RoomManagementPanel + useRoomGovernance | Fresh owner entitlement + scopes + Redis CAS; socket middleware | Có, read-only | 8 governance + 2 management UI tests PASS | P1/P2 | socket-server/room-governance.js; socket-server/server.js; components/cinema/RoomManagementPanel.tsx | Local checks pass; Redis/LiveKit/live integration UAT NOT RUN. Guest Pass bounded to room and VIP cosmetics/seats, never account entitlement. |
| Guest Pass | No | No | Yes | [~] PARTIAL | RoomManagementPanel + useRoomGovernance | Fresh owner entitlement + scopes + Redis CAS; socket middleware | Có, read-only | 8 governance + 2 management UI tests PASS | P1/P2 | socket-server/room-governance.js; socket-server/server.js; components/cinema/RoomManagementPanel.tsx | Local checks pass; Redis/LiveKit/live integration UAT NOT RUN. Guest Pass bounded to room and VIP cosmetics/seats, never account entitlement. |
| Simultaneous devices | Basic | More | Highest | [~] PARTIAL | Session UI pending | Internal lease transaction only; playback not connected | Có, read-only | NOT RUN | P1/P2 | lib/server/device-leases.ts; docs/device-leases-source.md | Source implemented; verification deferred by user. See Intelligence follow-through below for current source scope and remaining gaps. Historical checks do not cover this iteration. |
| Ads | Standard | Reduced/none depending current policy | None | [x] DONE | Có baseline | Server affiliate assignment + explicit impression/click | Có, read-only | affiliate; affiliate-interstitial; watch-access-server | P0 | lib/affiliate.ts; lib/server/affiliate.ts; components/monetization | Cadence 1/3/none giữ nguyên; không forced redirect; không kiểm soát ads từ nguồn phim bên ngoài. |
| Membership badge | CinePass | Plus | Ultra | [x] DONE | Có baseline | Authoritative entitlement; public only plan | Có, read-only | membership-badge; monetization-provider; share-card-artwork | P0 | components/monetization/MembershipBadge.tsx; app/api/public/memberships/[uid]/route.ts; lib/monetization.ts | Không duplicate subscription trong profile; styles theo ID là presentation, không security. |
| Upgrade identity inside Cinema | No | Some Plus identity | Full VIP identity | [~] PARTIAL | Có baseline | Server member plan; VIP character/badge | Có, read-only | cinema-character; cinema-character-sync; membership-badge | P1 | components/cinema/cinema-audience.ts; lib/cinema-character.ts; components/monetization/MembershipBadge.tsx | Source implemented; verification deferred by user. See Intelligence follow-through below for current source scope and remaining gaps. Historical checks do not cover this iteration. |

Summary: **13 DONE / 27 PARTIAL / 0 TODO / 0 BLOCKED** (40 features). Device leases are PARTIAL for internal foundation only, not active enforcement. Verified DONE stays 32.5%; new source has no fresh verification. Historical results below remain historical.

## Phase 0 — Audit
- [x] Tracking tạo trước code; audit và map đủ 40 dòng với source evidence.
- [x] Xác định duplicated checks, server authority, UI gating, admin visibility.

## Phase 1 — Capability Foundation
- [x] Canonical runtime socket-server/plan-capabilities.mjs + lib/plan-capability-types.ts; lib/plan-capabilities.mjs và monetization.ts re-export cho Next/backward compatibility. FE/API/socket cùng nguồn; typecheck, 171 web tests, 40 socket tests và build PASS.

## Phase 2 — Normalize Existing Features
- [x] Normalize Watch Party/Cinema vào capability chung; 8/36, quota 3/5 giữ nguyên; normal basic chat/reactions theo matrix. Local tests/build PASS; live UAT không được claim.
- [x] Normalize VIP character/seats/voice theo capability; huy hiệu đọc entitlement như cũ, không suy từ seat. Voice provider readiness vẫn PARTIAL trong matrix.
- [x] Ads cadence giữ nguyên 1/3/none. Share Card signature/noir/premiere enforce server; private fields opt-in. Pricing/account/Admin đọc cùng capability; Admin 40 rows read-only, component tests PASS.
- [~] Remote enforcement foundation normalize xong; product Remote còn thiếu UI và các command roadmap.

## Iteration 2 — PLUS-P1: hoàn tất implementation + local verification (2026-09-21)
- [x] Đã triển khai baseline free; Plus thêm favorite genres/library/completion affinity; Ultra thêm recent 30 ngày (half-life 7 ngày) và diversity. Feedback ẩn phim có ở mọi gói. Completion từng tập không loại cả phim bộ; chỉ trạng thái completed do người dùng đặt mới loại khỏi gợi ý trả phí.
- [x] Server resolve entitlement mỗi request, không nhận plan từ client; cold-start/opt-out có fallback. Catalog dùng nguồn biên tập + featured hiện có, không thêm model/LLM hoặc full-catalog retrieval.
- [x] Home có reason từng phim, hide, loading/error/retry/empty; response gắn UID+plan, abort khi đổi tài khoản, downgrade, logout hoặc refresh consent.
- [x] Tắt cá nhân hóa: không đọc history/profile/library/feedback để rank, không nhận recommendation events mới; GET read-only không tái tạo profile đã reset. Tắt/xóa không xóa watch history hay thư viện gốc.
- [x] Pricing/account/Admin mô tả capability đã thực thi; Movie DNA/Smart Lists/NL discovery vẫn tắt.
- [x] Kiểm tra chỉ chạy SAU khi implementation hoàn tất: 205 web tests (42 files), 40 socket tests, typecheck, check:tokens và build PASS. Desktop/mobile fixture 6 trạng thái đều PASS, không overflow/pageerror; nút hide 44px. Không chạy test giữa lúc triển khai.
- Implementation: lib/recommendation-ranking.ts; lib/server/personalization{,-features,-signals}.ts; lib/personalization.ts; socket-server/plan-capabilities.mjs; lib/plan-capability-types.ts; components/sections/{PersonalizedMovieSection,MovieSection}.tsx; components/account/{PersonalizationSetting,AccountPlanCard}.tsx; lib/plan-presentation.ts.
- Data: personalization/dismissedMovies/{uid}/{slug} là projection của dismiss event, TTL logic 180 ngày; nằm dưới rules server-only hiện có. Không thêm full scan/index/migration hoặc analytics event stream riêng.
- Quality boundary: deterministic heuristic, chưa có offline relevance evaluation/A-B test; không tuyên bố deep learning hoặc production quality.

## Iteration 3 — PLUS-P2 Movie DNA (implementation + local checks hoàn tất)
- Scope: extension trong Account > Phim của tôi; preview 2 thể loại cho CinePass, full 8 thể loại + khung giờ xem + completion theo phiên + preferences cho Plus; Ultra thêm top genres 30 ngày và đối chiếu thứ hạng với 180 ngày.
- Server: own-UID GET, entitlement thật mỗi request; DTO preview không chứa phần full/advanced. Không endpoint public, không lưu snapshot, không dữ liệu chia sẻ tự động.
- Consent: dùng personalizationEnabled hiện có; opt-out không đọc playback/profile. Cold start giữ ngưỡng 3 phim/60 phút; không đoán gu khi dữ liệu ít; kiểm tra lại consent trước khi trả kết quả.
- Không có metadata chủ đề/thời lượng chuẩn hóa: ghi rõ chưa khả dụng, không suy thời lượng phim từ activeSeconds, không suy tính cách/thuộc tính nhạy cảm.
- [~] Implementation hoàn tất: capability preview/full/advanced; aggregate read-only; own-UID API; Account panel + pricing/Admin/account benefits. DTO free không chứa paid fields.
- [x] Final checks: 226 web tests / 40 socket tests; typecheck, tokens, build (76 pages) PASS. Desktop/mobile 7 trạng thái không overflow/pageerror; ảnh ở .impeccable/review/movie-dna. Finish reviewer độc lập vẫn BLOCKED bởi usage limit; chưa deploy/live UAT.
- Design: extension theo brief docs/movie-dna-surface-brief.md, dùng tokens/component hiện có; không đổi DESIGN.md hoặc dựng visual world mới.

## Iteration 4 — PLUS-P3 Custom lists / Smart Lists
- Scope: mọi tier có danh sách thủ công riêng tư từ phim đã lưu; Plus/Ultra thêm AND rules: Sci-Fi, chưa đánh dấu xem, phim lẻ <120 phút, TMDB >=7 với >=100 lượt chấm, năm hiện tại/năm trước.
- Server giữ tối đa 20 definitions/user, 200 references/manual list; giới hạn kỹ thuật giống mọi tier, không phải quota bán hàng. Mỗi trang quét 20 phim, tối đa 4 catalog requests đồng thời, timeout 4s/request và cache catalog 10 phút. UI có tải tiếp và cảnh báo kết quả thiếu.
- Xác minh UID từ token, không nhận client plan. Smart create/edit/evaluate kiểm tra entitlement; downgrade giữ definitions, khóa dùng/sửa, cho phép xóa. Manual list/core library luôn miễn phí.
- Revision + RTDB transaction chống lost update/quota race; body 64KiB và 60 requests/phút/user. Namespace movieLists/movieListRate server-only, xóa cùng account-data.
- Smart Lists không dùng lịch sử phát/profile/personalization, chỉ dựa trên thư viện do người dùng chủ động lưu và trạng thái họ đánh dấu. Không phải dữ liệu public/shared.
- UI tự tải lại theo thay đổi thư viện/focus; chỉ đánh giá kết quả khi mở danh sách. Không background cron/production migration/deploy.
- Implementation và tests đã viết; chỉ chạy final verification sau khi hoàn tất source. Review độc lập đang bị giới hạn usage; không ghi là PASS.
- Surface brief: docs/smart-lists-surface-brief.md. Giữ tokens/font/components; không sửa PRODUCT.md hay DESIGN.md.

## Iteration 5 — PLUS-P4 Natural-language discovery (source implemented; verification deferred)
- User explicitly requests implementation without more tests/build/environment startup between tasks. New checks are DEFERRED, not assumed passing from iteration 4.
- No existing model/provider adapter found. Build an explainable intent parser and metadata ranking, labeled rule-based, not AI. No new paid provider or external profile transfer.
- Public basic filters remain. Own-UID discovery uses authoritative capability and consent: CinePass basic; Plus permitted taste/history; Ultra recent taste/diversity.
- Strict genre exclusions/type/runtime; soft theme/mood/context synopsis signals with visible limitations. No inferred age suitability or invented plot details.
- At most three distinct explained suggestions; do not silently relax strict constraints.
- Iteration 4 independent finish reviewer and documenter both failed on usage limit; no independent ship verdict.

## Iteration 6 — PLUS-P5/P6 Movie Night, shared lists and voting (source implemented; verification deferred)
- Continue source implementation only per latest user instruction; no test/build/env commands.
- Reuse friendship/block/privacy projections and existing notification inbox. Owner Plus/Ultra creates a private board; friends explicitly accept, CinePass may join/vote.
- Shared candidate list -> freeze/open voting -> per-user approvals -> aggregate overlap -> host confirms top result -> existing Watch Party dialog -> Cinema. No hidden reading of friends' taste/history.
- Authoritative owner entitlement and membership on every protected action; host downgrade pauses paid mutations without deleting data. User may leave/delete even if downgraded.
- Bound candidates/members/owned boards, validate catalog slugs, use RTDB transactions and revisions. Do not send external email, deploy, or modify live accounts.

## Phase 3 — Plus Intelligence
- [x] PLUS-P1 Personalized Home foundation: history/completion/genres/dismiss feedback/profile/library/recent, cold-start fallback và opt-out. Local verification PASS; đánh giá relevance/catalog thực thuộc follow-up, không đồng nghĩa deep personalization hoàn tất.
- [~] PLUS-P2 Movie DNA: preview/full/advanced foundation và local checks hoàn tất; thiếu themes/runtime metadata, live UAT và review độc lập.
- [~] PLUS-P3 Smart Lists: custom lists miễn phí + rule-based library filters Plus/Ultra đã triển khai và final local checks PASS; còn review độc lập và live Firebase UAT.
- [~] PLUS-P4 NL discovery: implemented intent/mood/runtime/themes/context/permitted taste; tối đa 3 explained lanes, metadata uncertainty visible. Rule-based, không AI. Verification/relevance evaluation deferred.
- [~] PLUS-P5 Movie Night Match: implemented invite → accept → proposals → approval vote → aggregate → host choice → Watch Party dialog → existing Cinema. Không auto-room link/invite; advanced taste match và UAT còn chờ.
- [~] PLUS-P6 Shared Watchlist + Group Vote: group list/frozen-round poll/winner/create-room CTA implemented. Free join/vote; Plus/Ultra host; chưa verification/live concurrency UAT.

## Phase 4 — Ultra Cinema Experience
### Iteration 7 — Room Themes source implemented; verification deferred
- Continue source-only work: no tests/build/typecheck/browser/environment startup.
- Data-driven six-theme catalog in the shared runtime; Default remains unchanged. Plus selects Default/Classic/Midnight; Ultra selects all six. This is an explicit implementation choice for the roadmap's unspecified "selected themes".
- Only the original authenticated room owner chooses a theme; succession to playback host is not ownership. All viewers experience the selected permitted theme without receiving the owner's entitlement.
- Store theme state separately from playback/heartbeat snapshots, with revision CAS and Redis TTL. Revalidate owner plan on selection and sync; downgrade renders Default while preserving the chosen preference.
- Update Three.js materials/lights in place without recreating the video, seat claims, camera or scene on every theme change. Reuse the existing Cinema tools menu for an accessible picker.

- [ ] ULTRA-P1 Visual VIP Identity: character/badge/nameplate, subtle entry/reactions.
- [~] ULTRA-P2 Room Themes: 6 immutable palettes, Plus 3/Ultra 6 choices, owner-only socket controls, Redis CAS/TTL, fresh entitlement sync, in-place materials/lights and menu picker implemented. No test/build/GPU/live UAT yet.
- [~] ULTRA-P3 Schedule Movie Night: schedule/invite/reminder/activate, reuse notifications. Source implemented; local verification below; live UAT pending.
- [~] ULTRA-P4 Co-host: scoped playback/invite/moderation/polls, không cấp mọi owner permission. Source implemented; local verification below; live UAT pending.
- [~] ULTRA-P5 Moderation: basic Plus; advanced Ultra kick/ban/mute/revoke voice/audit. Source implemented; local verification below; live UAT pending.
- [~] ULTRA-P6 Guest Pass: phiên có hạn, anti-abuse, không cấp permanent entitlement. Source implemented; local verification below; live UAT pending.
- [~] Remote: handset + screen/Cinema bridge + safe adjacent episode source implemented 2026-09-22; verification intentionally NOT RUN. Fullscreen requires gesture on viewing screen.

## Phase 5 — Growth
- [x] Basic Share Card miễn phí, Plus Noir, Ultra Premiere; fields/stats/posters opt-in.
- [ ] Monthly recap/growth loop đầy đủ còn roadmap.
- [~] Create Watch Party và Share Card có contextual CTA /pricing, không auto-checkout; các locked feature roadmap sẽ nối sau.

## Phase 6 — Analytics & Optimization
- [ ] Reuse event infrastructure; roadmap taxonomy: pricing_viewed, upgrade_cta_viewed, upgrade_cta_clicked, locked_feature_viewed, locked_feature_clicked, checkout_started, checkout_completed, plan_upgraded, plan_downgraded.
- [ ] Contexts: movie_dna, smart_list, watch_party_host, cinema_vip, voice, room_theme, remote, guest_pass.
- [ ] Measure normal→premium and premium→ultra; không duplicate events, checkout completion/plan change cần authority server.

## Decisions
- IDs normal/premium/ultra giữ nguyên; display CinePass/CinePass Plus/CinePass Ultra.
- Giá/catalog hiện có giữ nguyên; không sửa provider/fulfillment hay migration production.
- Capability runtime chỉ bật tính năng đang có; target roadmap phân biệt với quyền thực thi. Remote level full chỉ là existing command subset, không phải full target product.
- Canonical runtime đặt trong socket-server để giữ standalone deploy Root Directory hiện tại; lib chỉ re-export, không duplicate bảng quyền. Docker copy *.js/*.mjs, không copy secret.
- Quota/giá/provider/fulfillment không thay đổi. Pricing browser đọc Plus 49.000đ từ catalog hiện tại, dù builtin fallback 39.000đ; không ghi đè catalog.
- Normal chat/reactions basic và free Share Card là hai thay đổi hành vi có chủ đích theo target mới.
- Typecheck chỉ loại các nested Git worktrees ra khỏi project chính; không xóa/sửa code trong các checkout đó. Sửa thêm type narrowing status ở API audit Admin Users đã có sẵn, giữ nguyên validation.
- Không mark DONE trước verification.
- Yêu cầu task mới có verification; sẽ chạy scripts thực tế trong package.json phù hợp.

## Risks / Blockers
- Dirty worktree có nhiều thay đổi trước task; không reset/clean/revert.
- Deployment/index/provider/socket/LiveKit production phải kiểm chứng riêng; local test không đủ chứng minh.
- Simultaneous devices chưa chốt, giữ null. Guest Pass source trước phiên này đã có 2 lượt/phòng, tối đa 2 giờ; phiên này giữ nguyên, không phát minh quota mới.
- Lint BLOCKED ở bước setup ESLint (repo chưa có config/dependency). Không cài thêm package hay bỏ qua bằng disable lint; check:tokens vẫn PASS.
- Chưa chạy Firebase emulator/rules, LiveKit live audio, Redis multi-instance hoặc UAT accounts thật. Remote handset/episode/moderation còn thiếu. Không deploy trong task.
- Build PASS có log dynamic-server-usage cho ba admin API cũ (được output ƒ), không phải lỗi build; Browserslist outdated warning không được tự nâng dependency.
- Browser tích hợp/view_image lỗi sandbox ACL; dùng bundled headless Playwright qua shell được cấp quyền và đọc screenshot để xác minh pricing. Admin/account/Share Card kiểm bằng component/server tests, không đăng nhập account production.
- Impeccable giữ visual hiện tại, chỉ làm rõ quyền hiện có/roadmap và CTA. PRODUCT.md legacy/context stale được giữ nguyên, không tự rewrite design docs.

## Files Changed
Iteration 1 chạm 35 file dưới đây. Iteration 2 liệt kê riêng ở cuối danh sách. Working tree còn nhiều sửa đổi từ trước; không quy tất cả git diff cho task này, không stage/commit/revert.

- `TASK_MONETIZATION_TIER_MATRIX.md`
- `lib/plan-capability-types.ts`
- `socket-server/plan-capabilities.mjs`
- `lib/plan-capabilities.mjs`
- `lib/plan-presentation.ts`
- `lib/monetization.ts`
- `lib/cinema-layout.ts`
- `lib/cinema-character.ts`
- `socket-server/watch-party-core.js`
- `socket-server/cinema-seats.js`
- `socket-server/server.js`
- `socket-server/remote-access.js`
- `lib/affiliate.ts`
- `lib/server/affiliate.ts`
- `lib/server/profile.ts`
- `lib/server/share-card.ts`
- `components/account/ShareCardBuilder.tsx`
- `components/pages/PricingPage.tsx`
- `components/account/AccountPlanCard.tsx`
- `components/admin/PlansAdminPage.tsx`
- `components/admin/PlanCapabilityOverview.tsx`
- `components/pages/WatchPartyPage.tsx`
- `components/ui/CreateWatchPartyDialog.tsx`
- `socket-server/Dockerfile`
- `socket-server/README.md`
- `tsconfig.json`
- `app/api/admin/users/[uid]/audit/route.ts`
- `tests/monetization.test.ts`
- `socket-server/test/watch-party-core.test.js`
- `tests/share-card-context.test.ts`
- `tests/plan-capabilities.test.ts`
- `tests/plan-capability-ui.test.tsx`
- `tests/share-card-capabilities.test.ts`
- `tests/share-card-builder-capabilities.test.tsx`
- `socket-server/test/remote-access.test.js`

### Iteration 2 — 19 files (bao gồm tracking)
- `TASK_MONETIZATION_TIER_MATRIX.md`
- `lib/plan-capability-types.ts`
- `socket-server/plan-capabilities.mjs`
- `lib/personalization.ts`
- `lib/recommendation-ranking.ts`
- `lib/server/personalization.ts`
- `lib/server/personalization-features.ts`
- `lib/server/personalization-signals.ts`
- `lib/plan-presentation.ts`
- `components/sections/MovieSection.tsx`
- `components/sections/PersonalizedMovieSection.tsx`
- `components/account/PersonalizationSetting.tsx`
- `components/account/AccountPlanCard.tsx`
- `tests/personalization-index.test.ts`
- `tests/plan-capabilities.test.ts`
- `tests/recommendation-ranking.test.ts`
- `tests/recommendation-server.test.ts`
- `tests/recommendation-route.test.ts`
- `tests/personalized-home.test.tsx`

## Verification History

| Date | Phase | Command | Result | Notes |
| --- | --- | --- | --- | --- |
| 2026-09-20 | Step 0 | git branch --show-current; git rev-parse HEAD | Recorded | No source edits yet |
| 2026-09-20 | Baseline | npm test -- tests/monetization.test.ts tests/affiliate.test.ts tests/membership-badge.test.tsx tests/monetization-provider.test.tsx tests/share-card-context.test.ts tests/share-card-artwork.test.ts | PASS | 6 files / 27 tests |
| 2026-09-20 | Baseline | npm --prefix socket-server test | PASS | 36 tests |
| 2026-09-20 | Phase 1 | node node_modules/typescript/bin/tsc --noEmit --incremental false | FAIL → PASS | fixed literal capacity type, prior admin status narrowing, excluded nested worktrees only |
| 2026-09-20 | Phase 1–2 | npm test -- tests/plan-capabilities.test.ts tests/monetization.test.ts tests/affiliate.test.ts tests/cinema-character.test.ts tests/share-card-context.test.ts tests/share-card-artwork.test.ts | PASS | 6 files / 36 tests |
| 2026-09-20 | Phase 2 | npm test | PASS | 37 files / 168 tests; includes payment/catalog and prior Admin Users |
| 2026-09-20 | Phase 2 | npm --prefix socket-server test | PASS | 40 tests; direct helper cases for unauthorized/downgraded Remote |
| 2026-09-20 | Phase 2 | npm run lint | BLOCKED | No ESLint config; Next prompts initial setup, exits 1; no packages installed |
| 2026-09-20 | Phase 2 | npm run check:tokens | PASS | No broken/mismatched token classes |
| 2026-09-20 | UI pass | impeccable detect --json (6 edited UI targets) | PASS | [] findings; scan once |
| 2026-09-20 | Phase 2 final | npm test | PASS | 38 files / 171 tests, gồm UI downgrade/opt-in mới |
| 2026-09-20 | Phase 2 final | node node_modules/typescript/bin/tsc --noEmit --incremental false | PASS | Rerun sau sửa test option exact; no TS errors |
| 2026-09-20 | Phase 2 | npm run build | PASS | 76 static pages, compiled/type validation/traces complete |
| 2026-09-20 | Phase 2 final | npm run build | PASS | Rerun sau sửa upsell copy và test; exit 0 |
| 2026-09-20 | Browser QA | bundled Playwright + Edge headless, local /pricing | PASS | 1440×1000 and 390×844; no horizontal overflow or pageerror; roadmap visible, screenshot inspected |
| 2026-09-20 | Review | graph detect_changes / affected_flows / tests_for + source review | Reviewed | Graph lacks new callback/test edges; actual test files + results are evidence, no staging for graph |
| 2026-09-20 | Review | git diff --check | PASS | Only CRLF normalization warnings |

### Iteration 2 — final checks (chỉ chạy sau implementation)

| Date | Command / check | Result | Evidence / boundary |
| --- | --- | --- | --- |
| 2026-09-21 | npm test | PASS | 42 files / 205 tests; thêm 34 ca so với iteration 1; toàn bộ pass ngay lượt kiểm tra code cuối |
| 2026-09-21 | npm --prefix socket-server test | PASS | 40 tests; shared capability runtime không phá socket |
| 2026-09-21 | node node_modules/typescript/bin/tsc --noEmit --incremental false | PASS | exit 0 |
| 2026-09-21 | npm run check:tokens | PASS | Không có class màu hỏng/lệch token |
| 2026-09-21 | npm run build | PASS | exit 0; 76 static pages; warning Browserslist/admin dynamic route cũ, không nâng dependency |
| 2026-09-21 | impeccable detect --json (4 edited components) | PASS | [] findings; giữ visual identity và bổ sung error/empty/feedback UX |
| 2026-09-21 | graph detect_changes / affected_flows + source review | Reviewed | Graph chưa đủ edges cho untracked/callback; source và test thực là evidence |
| 2026-09-21 | git diff --check (iteration tracked source) | PASS | Chỉ cảnh báo LF/CRLF, không whitespace error |
| 2026-09-21 | Playwright Edge headless fixture, 1440x1000 + 390x844 | PASS | personalized/disabled/cold_start/empty/error/loading; không pageerror/overflow; hide 44px và lưu xong mới gỡ card |
| 2026-09-21 | Live account / Firebase emulator / relevance evaluation | NOT RUN | Không deploy hoặc ghi dữ liệu người dùng thật; cần UAT riêng |
| 2026-09-21 | npm run lint | NOT RERUN | Blocker ESLint setup đã ghi ở iteration 1; không cài dependency |

Browser fixture dùng component thật, CSS và font Be Vietnam Pro từ build; mock Auth/entitlement/API, adapter next/link và next/image, poster fallback có sẵn. Fixture ban đầu thiếu process/React runtime; đã sửa môi trường fixture, không sửa source sản phẩm để né test. Đây không phải authenticated production E2E.
- Script và ảnh: `C:\Users\Phuong Nam\AppData\Local\Temp\cinemind-personalization-c89a227c`.
- Desktop: `personalized-1440.png`; mobile: `personalized-390.png`; ảnh disabled/error cùng thư mục.
- Đã xem ảnh trực tiếp; preview HTTP/browser tự đóng sau khi chạy. Không thêm route hoặc fixture vào repo.
- Không có source implementation nào được sửa sau khi test/typecheck/build PASS; các cập nhật sau đó chỉ là fixture tạm và tracking.

### Browser evidence — iteration 1
- Desktop: `C:\Users\PHUONG~1\AppData\Local\Temp\cinemind-tier-ui-btTobr\pricing-1440.png`
- Mobile: `C:\Users\PHUONG~1\AppData\Local\Temp\cinemind-tier-ui-btTobr\pricing-390.png`
- Only local read-only pricing reviewed in browser. Authenticated admin/account/Share Card covered by mocks/component tests, not live production UAT.

### Iteration 3 — local verification record
- npm test: 46 files / 226 tests PASS.
- npm --prefix socket-server test: 40 PASS.
- TypeScript noEmit, npm run check:tokens, npm run build: PASS (76 static pages).
- UI detector: [] findings. Desktop/mobile fixture: advanced/full/preview/disabled/collecting/error/loading, no overflow/pageerror. Screenshots: .impeccable/review/movie-dna.
- Source: lib/movie-dna.ts; lib/server/movie-dna.ts; app/api/me/movie-dna/route.ts; components/account/MovieDnaPanel.tsx; AccountPage/AccountPlanCard; capability runtime/types/presentation; tests/movie-dna*.test.ts(x); plan-capability tests; docs/movie-dna-surface-brief.md; tracking.
- Independent finish reviewer could not run (usage limit). This is not a ship verdict or live account verification.

### Iteration 4 — changed files
- lib/movie-lists.ts
- lib/server/movie-lists.ts
- lib/server/movie-list-request.ts
- app/api/me/lists/route.ts
- app/api/me/lists/[id]/route.ts
- app/api/me/lists/library/route.ts
- components/account/MovieListsPanel.tsx
- components/account/MovieListEditor.tsx
- components/account/MovieListResult.tsx
- components/account/AccountPage.tsx
- lib/api.ts (optional AbortSignal; existing callers unchanged)
- lib/plan-capability-types.ts
- socket-server/plan-capabilities.mjs
- lib/plan-presentation.ts
- firebase-database.rules.json
- app/api/me/account-data/route.ts
- tests/movie-lists.test.ts
- tests/movie-lists-server.test.ts
- tests/movie-lists-route.test.ts
- tests/movie-lists-panel.test.tsx
- tests/plan-capabilities.test.ts
- tests/plan-capability-ui.test.tsx
- docs/smart-lists-surface-brief.md
- TASK_MONETIZATION_TIER_MATRIX.md

### Iteration 4 — final verification
- npm test: 261/262 PASS; existing SePay module-import test timed out at 5000ms under parallel load.
- npm test -- --maxWorkers=2: 50 files / 262 tests PASS, including all 36 new list cases and the same unchanged payment test. No timeout threshold/config or payment code changed.
- npm --prefix socket-server test: 40/40 PASS.
- node node_modules/typescript/bin/tsc --noEmit --incremental false: PASS.
- npm run check:tokens: PASS.
- impeccable detect --json on the 3 new UI components: [] findings.
- Scoped git diff --check: PASS; CRLF normalization warnings only.
- Graph impact: shared lib/api.ts has broad dependents, optional signal preserves all existing callers. tests_for found direct list-service coverage. detect_changes/affected_flows showed unrelated dirty-tree names/0 flows, so source and actual test results remain authoritative.
- npm run build: PASS, exit 0, 76 static pages; /account 29.2kB / first-load 292kB. Existing Browserslist and 3 admin dynamic-route warnings unchanged.
- Desktop/mobile fixture: PASS 7 states x 2 viewports (1440x1000, 390x844), no overflow/pageerror, buttons >=44px; create manual/smart submit flows work with synthetic data. Main agent opened desktop/mobile and both mobile form captures. Evidence: .impeccable/review/smart-lists; script: C:/Users/Phuong Nam/AppData/Local/Temp/cinemind-lists-20260921/preview.cjs. Browser/server closed after capture; not a production-authenticated E2E.
- No live Firebase emulator, production account CRUD, or deploy. Independent UI review/documenter remains pending due agent usage limit. No new DESIGN.md or PRODUCT.md drift repair.

## Next 5 priorities
### Iteration 5–6 handoff
- Latest instruction honored: no new test, typecheck, build, detector, browser, environment startup, migration, live account deletion or deploy. Only source/document reads and apply_patch edits. Older iteration 4 PASS results are historical.
- New source tests (not executed): tests/discovery.test.ts; tests/movie-night.test.ts; tests/movie-night-server.test.ts. Updated capability/presentation assertions; still NOT RUN.
- Account removal: user explicitly approved code cleanup of owned groups, external membership/invite indexes and own votes. Integrated into existing authenticated account-data DELETE; other accounts/libraries/other members' votes in surviving groups are untouched. No real data was deleted.
- Notification identifiers include owner + group UUID; notification delivery failure returns a warning after durable board mutation, not a false mutation failure. No new email channel.
- Movie Night UI uses existing design tokens, Buttons, explicit inline confirmations and existing Watch Party creation dialog; per Impeccable, preserves incumbent visual language. Finish/browser/device review deferred by user instruction; no independent ship verdict.
- Source: lib/discovery.ts; lib/server/discovery.ts; app/api/me/discovery/route.ts; components/discovery/NaturalLanguageDiscovery.tsx; app/ai-recommender/page.tsx; components/movie-mood-recommender.tsx; lib/api.ts.
- Source: lib/movie-night.ts; lib/server/movie-night-access.ts; lib/server/movie-nights.ts; lib/server/movie-night-delivery.ts; lib/server/movie-night-request.ts; app/api/me/movie-nights/{route.ts,friends/route.ts,[ownerUid]/[id]/route.ts}; app/movie-nights/{page.tsx,[ownerUid]/[id]/page.tsx}.
- UI: components/movie-nights/{useNightApi.ts,MovieNightHub.tsx,MovieNightPage.tsx,NightPlanning.tsx,NightVoting.tsx,WinnerWatchParty.tsx}; components/account/AccountPage.tsx.
- Integration: socket-server/plan-capabilities.mjs; lib/plan-capability-types.ts; lib/plan-presentation.ts; lib/account-types.ts; firebase-database.rules.json; app/api/me/account-data/route.ts.
- Briefs: docs/discovery-surface-brief.md; docs/movie-night-surface-brief.md. No global visual-system drift repair.

### Iteration 7 file evidence and boundary
- Shared catalog/types: socket-server/cinema-theme-catalog.mjs; lib/cinema-theme-types.ts; lib/cinema-themes.ts; lib/plan-capability-types.ts; socket-server/plan-capabilities.mjs.
- Server: socket-server/cinema-themes.js; socket-server/server.js. State lives outside room JSON so unrelated playback writes cannot overwrite a selection; room deletion clears state and Redis has matching TTL.
- Client: hooks/useCinemaTheme.ts; hooks/useWatchParty.ts; components/cinema/CinemaThemePicker.tsx; CinemaRoom.tsx; CinemaScene.tsx; cinema-architecture.ts; components/pages/WatchPartyPage.tsx.
- Source-only tests: socket-server/test/cinema-themes.test.js; tests/cinema-theme-picker.test.tsx. Neither executed. No test, typecheck, build, browser, detector, environment startup, deployment or live-data operation.
- Presentation/brief: lib/plan-presentation.ts; docs/cinema-themes-surface-brief.md. Impeccable guided the incumbent-surface extension; visual verification and independent finish handoffs deferred by explicit user instruction.
- Original room owner selects a palette; all viewers receive the effective palette. No visitor entitlement, VIP seat, microphone or playback permission is upgraded by a room theme.
- Entitlement checked at mutation and sync, every 30 seconds while the page is visible plus focus/reconnect. Temporary verification failure renders Default and offers retry. Downgrade retains preference but renders Default if unavailable. Not instant entitlement push.
- Scope: material/light palettes on the same auditorium. Imported chair models, camera, geometry, seat reservation and video projection are unchanged; no new decorative particles, flashing animation or raster assets.
- Phase 3 follow-through: expired invites pruned from boards now clear their inbox/index entries; membership reverse link is persisted before joining so account deletion can find own votes even if post-commit notification delivery fails. No live cleanup executed.

### Remaining priorities (ordered)
1. P0: Deployment/UAT web+socket+LiveKit/Redis + Firebase rules; chuẩn hóa ESLint config trong task riêng. Không tự gọi production ready.
2. P1 Plus: live-account UAT + đánh giá relevance của tier-aware ranking bằng catalog thực; mở rộng retrieval có kiểm chứng, giữ baseline free và consent.
3. P1 Plus: final verification iteration 5–6 khi user cho phép; NL relevance evaluation, mở rộng có kiểm chứng metadata/retrieval; không gắn nhãn AI cho heuristic.
4. P1 Plus: Movie Night live friendship/concurrency/deletion UAT; advanced consented matching và explicit room link/invite workflow. Nền tảng shared list/group vote đã có source.
5. P1 Ultra: Remote source verification and real-device UAT; visual identity; scoped moderation/co-host/schedule/Guest Pass với server audit/anti-abuse. Room Themes local tests PASS; Redis/GPU/device UAT pending. Governance and Schedule source now present with local tests, live integration pending.

## Reconcile 2026-09-22 — current session
- Branch codex/fix-watch-access-cinema-characters; HEAD 1633339cf34492718ac1b1de80c2860cd07fbf8a. Dirty worktree preserved.
- Themes iteration 7 and Governance source exist. Co-host / Host moderation / Guest Pass corrected TODO -> PARTIAL; no dedicated governance tests existed at audit.
- DONE progress: 13/40 = 32.5%. PARTIAL is not counted as completed. Historical PASS is not verification of this source.
- Governance/Themes/Schedule instruction authorized tests, typecheck, tokens and build for that earlier milestone only. The subsequent Remote instruction below defers verification; earlier PASS results do not cover Remote changes.
- Next: verify/fix Themes and Governance, then Ultra Schedule Movie Night; no production/live-data writes.

### Governance/Themes targeted milestone
- 2026-09-22: node --test socket-server/test/room-governance.test.js socket-server/test/cinema-themes.test.js: 13/13 PASS.
- Added owner/co-host scope, downgrade/rejoin, bans/kicks, pass expiry/revoke/use limit, CAS conflict, privacy and provider-failure tests.
- Fixed kick/ban revoking Guest Pass; refresh releases invalid guest VIP reservations without renewing idle attendees. Presentation reflects implemented governance instead of TODO.
- Redis Lua/multi-worker and LiveKit provider checks remain NOT RUN.

### Schedule milestone 2026-09-22
- Ultra owner schedule/reschedule/cancel/activate added to existing Movie Night mutation path. Select film first; 15 minutes to 90 days; UTC epoch storage and device-local input. Existing friend invitation/acceptance retained.
- Capability hosting.schedule enabled only for Ultra; participants retain their own entitlement. Activation unlocks existing Watch Party preparation, does not create a second room system or auto-create room.
- Internal jobs are written before board CAS, bound to revision token; stale jobs discard themselves. Notification transactions preserve existing read state; partial delivery retries; repeated activation is idempotent. No email/provider additions.
- Targeted: 13 movie-night-server tests + 3 schedule UI + 2 governance UI PASS; TypeScript PASS after narrowing correction. Full socket 53/53 PASS; tokens PASS; UI detector [] findings.
- New cron GET /api/cron/movie-nights uses existing CRON_SECRET pattern; configure periodic invocation only in a separate deployment. Firebase movieNightScheduleJobs server-only + dueAt index source added, not deployed.

### Final verification 2026-09-22
- Full web first attempt via npm: 291/292 PASS; unchanged SePay module import exceeded 5-second test timeout. npm/PowerShell invocation did not forward the worker flag in displayed command. No payment or test-timeout changes.
- Direct node node_modules/vitest/vitest.mjs run --maxWorkers=1: 56 files / 292 tests PASS. New late-reminder/activation race regression added afterward: final targeted movie-night-server suite 14/14 PASS. Total current test inventory: 293 web tests; not claiming a single full 293-test run.
- npm --prefix socket-server test: 53/53 PASS. node node_modules/typescript/bin/tsc --noEmit --incremental false: PASS after final schedule/notification changes.
- npm run check:tokens: PASS. Impeccable detector for NightSchedulePanel/MovieNightPage: [] findings.
- Local browser fixture: 5 states (owner/new/member/downgrade/busy) x 1440 and 390 widths, no overflow/pageerror. Main agent inspected both owner screenshots after fixing fixture-only font classes/assets. Real components + current Next CSS/fonts; synthetic data, not authenticated full-app E2E. Fixture initially lacked favicon handling and next/font variables; those fixture errors were corrected without product changes.
- Evidence: .impeccable/review/movie-night-schedule/{owner,new,guest,downgrade,busy}-{1440,390}.png; fixture script .impeccable/review/schedule-ui.cjs. Browser and local HTTP server closed.
- Graph detect_changes/affected_flows used before source review. Scoped detect still reports unrelated dirty-tree symbols and 0 flows; graph output is not treated as coverage proof. tests_for recognizes governance tests; source plus actual runs are authoritative.
- Scoped tracked git diff --check: PASS. No stage/commit/reset/clean/checkout/revert. No payment/pricing/provider/fulfillment changes from this session.
- NOT RUN: Firebase emulator/rules, deployed cron/index, Redis multi-instance, LiveKit live revoke/audio, real accounts and production deployment. Lint not rerun: prior missing ESLint configuration blocker remains; no dependencies installed.

### Files changed in this session (not the entire pre-existing dirty tree)
- TASK_MONETIZATION_TIER_MATRIX.md
- socket-server/room-governance.js; socket-server/server.js; socket-server/plan-capabilities.mjs
- socket-server/test/room-governance.test.js
- lib/plan-presentation.ts; lib/account-types.ts; lib/movie-night.ts
- lib/server/movie-night-access.ts; lib/server/movie-nights.ts; lib/server/movie-night-delivery.ts; lib/server/movie-night-schedule.ts
- components/movie-nights/MovieNightPage.tsx; components/movie-nights/NightSchedulePanel.tsx
- app/api/cron/movie-nights/route.ts; firebase-database.rules.json
- tests/plan-capabilities.test.ts; tests/movie-night-server.test.ts; tests/movie-night-schedule-panel.test.tsx; tests/room-management-panel.test.tsx
- docs/movie-night-surface-brief.md; docs/movie-night-schedule-operations.md
- Local fixture/evidence under .impeccable/review (not production routes).

- Final production build: npm run build PASS, exit 0, 77 static pages; Movie Night detail and cron routes emitted. Existing Browserslist outdated and three admin dynamic-server-usage messages remain; no dependency or unrelated API changes.
- Final status: 13 DONE / 26 PARTIAL / 1 TODO; 32.5% DONE under the matrix definition. Schedule and Governance remain PARTIAL for remaining live integration/operational verification; Remote remains PARTIAL and simultaneousDevices remains null/TODO.

- After build: copy-only readiness strings in lib/plan-presentation.ts synchronized with these results; no behavioral source changes. Final targeted capability/UI tests recorded separately.
- Final copy verification: node node_modules/vitest/vitest.mjs run tests/plan-capabilities.test.ts tests/plan-capability-ui.test.tsx --maxWorkers=1: 2 files / 11 tests PASS. No source changes after this check.

## Remote iteration — 2026-09-22 (source complete, verification deferred)
- Current user supersedes attached prompt verification: do not run tests/build; typecheck/token detector/browser are also deferred to conserve usage. Test source may be added, but no new PASS is claimed.
- Reuse existing 2-minute, single-use pair codes. Pairing now requires Firebase authentication for the screen account and binds the signed Remote token to a specific screen identity. Invalid account/room does not consume another account's valid code; Redis does conditional consume atomically.
- Remote socket admits only remote:sync / remote:command. It cannot directly invoke owner/co-host, voice, playback, character, moderation or presence handlers. Commands recheck current Firebase entitlement and the paired screen's legitimate playback authority.
- Basic Plus/Ultra play/pause/toggle/seek/relative seek/resync; previous/next requires series metadata, same source server, adjacent available HLS episode and existing episode:change policy/quota flow. No handset-supplied URLs.
- Handset /remote uses separate UID-bound sessionStorage, fresh Firebase token on reconnect, status polling, one command at a time and no automatic command replay. Screen bridge targets one connected screen socket to avoid duplicate toggle/episode fan-out.
- Ultra volume/mute controls the actual HLS/Cinema element. Native fullscreen is explicitly blocked with FULLSCREEN_REQUIRES_SCREEN because it needs a gesture on the viewing device; UI explains this boundary.
- Current summary remains 13 DONE / 26 PARTIAL / 1 TODO. Remote stays PARTIAL until fresh tests/typecheck/build and device integration verification are allowed and pass.

### Remote handoff
- Source review tightened asynchronous lifecycle handling: ignore command/sync/pair acknowledgements from an obsolete connection; disconnect clears pending state; cancellation invalidates late pairing results. Three primary controls stack icons and labels for narrow handset layouts.
- Source added/updated: app/remote/page.tsx; components/remote/RemoteControlPage.tsx and RemotePairingPanel.tsx; hooks/useRemoteHandset.ts, useRemoteScreen.ts, useRemotePlayer.ts and useWatchParty.ts; lib/remote-control.ts; components/pages/WatchPartyPage.tsx; components/ui/SyncedHlsPlayer.tsx; components/cinema/CinemaRoom.tsx and useCinemaVideo.ts.
- Server/capability source: socket-server/remote-handlers.js, server.js, watch-party-core.js, plan-capabilities.mjs; lib/plan-capability-types.ts and plan-presentation.ts.
- Test source: socket-server/test/remote-handlers.test.js, remote-access.test.js; tests/remote-control-page.test.tsx and plan-capability-ui.test.tsx. These files were authored/updated only; NOT RUN.
- Documentation: docs/remote-control-surface-brief.md; docs/remote-control-operations.md; this matrix.
- NOT RUN for Remote: all tests, typecheck, token checks, build, browser fixtures, Firebase/Redis integration and real-device UAT. No fresh PASS or production-readiness claim. No staging, commit or deployment.
- Next verification must exercise wrong-account and expired pairing, reconnect without replay, entitlement downgrade, Guest Pass boundaries, owner/co-host playback scope, previous/next episode quotas, HLS/Cinema volume/mute and mobile autoplay constraints.

### Remote follow-up — session lifecycle (source only)
- Expiry now closes handset sessions even while offline/hidden; visibility restoration checks expiry before reconnect. Restored sessions require finite expiry and a non-empty token.
- Terminal room/account errors disconnect immediately and invalidate pending acknowledgements. A downgrade response invalidates older sync responses so they cannot restore stale controls.
- Added tests/remote-handset-lifecycle.test.tsx: offline expiry, terminal-event late ack, downgrade versus pending sync, reconnect without command replay, wrong-account restored session. Test source only, NOT RUN.
- No test/build/typecheck/browser execution. Remote remains PARTIAL; overall totals unchanged.

## Intelligence follow-through — source only
- [~] PARTIAL — source implemented; verification deferred by user. No tests created/edited/executed; no build/typecheck/lint/browser/dev server/emulator/deploy or live-data operations.
- P1 scorer continuation: lib/recommendation-ranking.ts now accepts an internal synchronous scorer with immutable, consent/capability-gated numeric signals (no UID, title or raw history). Invalid/throwing scores fall back per candidate to deterministic scoring; finite adapter scores are bounded before rounding. Default production scorer remains deterministic; no external model/provider is connected. Generic catalog explanations no longer claim measured popularity. Adapter fallback, opt-out isolation and malformed metadata checks remain deferred.
- P1–3: tier-v2 bounded public retrieval and Ultra context/repeat signals; strict Discovery year/runtime/genre conditions, quoted reference comparison and permitted recent-title exclusion; DNA recent-sample threshold and four-week trends. No external AI model. Follow-up below records the newer metadata, parser and aggregate source; wider semantic language handling remains open.
- P4: lib/server/community.ts; lib/community.ts; components/pages/CommunityPage.tsx; lib/movie-night.ts; lib/server/movie-night-access.ts; components/movie-nights/NightVoting.tsx. Public genre/rating explanations and explicit current-member vote coverage. No raw private history. Auto-retrieval and broader consented group matching remain open.
- P5–7: weekly trends in paid DNA; Plus/Ultra Cinema avatar accents and speaker badges; reaction allowlists 6/8/10, fresh tier check, server premium marker, existing lightweight animation/reduced-motion and wrapping controls. Analytics panel and entrance identity are now source-wired as recorded below. Playback metadata type/runtime remains unavailable for historical analysis.
- P8: lib/server/device-leases.ts; docs/device-leases-source.md. Internal RTDB transaction/config foundation only. No quotas configured or active playback enforcement. Start/renew/close ordering is now implemented below; verified browser/admission identity, web/socket integration and management UI remain required.
- P9: lib/monthly-recap.ts; lib/server/monthly-recap.ts; app/api/me/monthly-recap/route.ts; components/account/MonthlyRecapPanel.tsx; components/account/AccountPage.tsx. Private previous-calendar-month recap: basic totals, Plus genre/completion, Ultra sufficiently sampled prior-month comparison. Fresh consent/tier, no saved public snapshot or automatic sharing. Share Card/standout title/taste-shift theme remain open.
- P10: lib/monetization-events.ts; lib/server/monetization-events.ts; app/api/me/monetization-events/route.ts; hooks/useMonetizationSignal.ts; components/pages/PricingPage.tsx. Strict allowlist, server plan, UUID dedup across days, 200/day cap, opportunistic 30-day pruning. Pricing view plus selected visible CTA emitters are wired below; payment/plan projection helpers remain server-only and unused by report readers. Remaining contexts and background retention remain open.
- Account-data deletion source includes own monetization signals/device leases/dismissed projection. Personalization reset clears monetization signals. No real data was deleted.
- All new source remains PARTIAL. Verified DONE stays 13/40 (32.5%); no defensible overall source-completion percentage is claimed. Existing unrelated dirty changes and historical verification preserved.

### Intelligence continuation - connected source slices
- [~] PARTIAL - source implemented; verification deferred by user. No tests authored/edited/run, no build/typecheck/lint/browser/server/deploy/live-data commands.
- P1: removed synthetic editorial Movie records (which invented series type and category slugs). Public editorial slugs reuse catalog records or fetch at most 12 details with four-second deadlines; failed detail reads are omitted, existing catalog remains fallback. No private library/history enters provider retrieval. Ultra reranking now also penalizes repeated known catalog types. Main files: lib/server/recommendation-candidates.ts; lib/server/personalization.ts; lib/recommendation-ranking.ts.
- P2: quoted titles no longer become accidental genre/year constraints; multiple quoted references and ambiguous/negated formats request clarification. Conjoined year bounds intersect rather than taking only the first condition. Discovery UI shows parsed year, reference, recent-title exclusion and genre intersection/union. Files: lib/discovery.ts; components/discovery/NaturalLanguageDiscovery.tsx. Arbitrary semantic differences and broader unsupported hard constraints still require clarification; no LLM provider activated.
- P3: lib/viewing-insights.ts derives genre balance (normalized entropy with split multi-genre minutes), metadata coverage and multi-session titles from qualified non-estimated sessions. Server passes aggregate only to advanced DNA. UI explicitly distinguishes returning to a title from rewatching and avoids psychological/exploration claims. Files: lib/server/personalization-features.ts; lib/movie-dna.ts; lib/server/movie-dna.ts; components/account/MovieDnaPanel.tsx.
- P4: balancedShortlist in lib/movie-night.ts uses diminishing weight for already-represented positive voters and explicit negative votes. Server projects it only to joined members of currently entitled groups; NightVoting displays explanations without changing winner rules. No private history, auto-add or inferred abstention. Broader catalog group retrieval remains open.
- P5: components/account/ViewingAnalyticsPanel.tsx connects the existing /api/me/viewing-analytics read model to AccountPage. Basic totals, Plus genre/time/completion/weekly/monthly views, Ultra recent versus earlier-period shifts; account/tier remount, consent/focus refresh and retry states. lib/server/viewing-analytics.ts now rechecks entitlement after reading history. Historical type/runtime gaps remain explicit; no duplicate analytics event ingestion added.
- P6: CinemaLiveOverlay receives current room members and briefly displays at most two Ultra entrances, excludes the initial snapshot, suppresses identity after downgrade/disconnect and clears timers. DOM only, no additional Three.js render loop; speaker badges and avatar accents retained.
- P8: start requires a trusted-server admission timestamp valid for 90 seconds; renewal only extends a live tab. Close retains a 90-second tombstone, including close-before-start; downgrade closes displaced tabs; retries use fresh time. Closed entries do not consume device quota. Technical bookkeeping bounds are not product quotas. Still internal/unwired: do not advertise or enable device limits until verified identity, all playback paths and quota decisions are complete.
- P10: components/monetization/MonetizationLink.tsx emits views only at 50% intersection while document visible; clicks remain non-blocking. Wired contexts: pricing, movie_dna, smart_list, discovery, movie_night. Existing server consent/allowlist/plan/dedup rules retained. No client payment-completion or plan-change writes.
- Push preparation: existing worktree includes extensive unrelated source, tests, assets and nested worktrees. No broad staging or push performed; scope clarification requested before publishing those changes. All existing changes preserved.
