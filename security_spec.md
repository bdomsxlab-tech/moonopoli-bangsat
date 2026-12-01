# Security Specification — MONOPOLI RAKYAT: NEGERI SERBA NAIK

## Data Invariants
1. **Owner-Only Profile & Cloud Save**: Dokumen di `/users/{userId}` dan `/saves/{userId}` hanya boleh dibaca dan ditulis oleh pengguna terautentikasi dan terverifikasi email yang `request.auth.uid == userId`. Operasi `list` diblokir total pada kedua koleksi tersebut.
2. **Public Leaderboard Integrity**: Koleksi `/leaderboard/{entryId}` hanya menampilkan dokumen dengan `isPublic == true` untuk query `get` dan `list`. Penulisan `create` hanya diizinkan bagi pengguna terverifikasi dengan `incoming().uid == request.auth.uid`, nilai skor/kesejahteraan/reputasi berada dalam batas wajar, dan stempel waktu persis sama dengan `request.time`. Entri bersifat immutable (`update` dilarang).
3. **Owner-Isolated Analytics**: Koleksi `/analytics_events/{eventId}` mewajibkan `resource.data.uid == request.auth.uid` baik untuk `get` maupun `list`, serta `incoming().uid == request.auth.uid` dan `incoming().createdAt == request.time` pada `create`.
4. **Native Structured Storage**: Cloud save tidak pernah menggunakan `JSON.stringify` raksasa; seluruh array (`players` <= 4, `tilesOwnership` <= 36) dan string dibatasi ukuran maksimumnya.

## The "Dirty Dozen" Payloads (Expected: PERMISSION_DENIED)
1. **Identity Spoofing on User Create**: `POST /users/uidA` oleh `uidB` -> ditolak karena `request.auth.uid != userId`.
2. **Shadow Field Injection on Profile**: `POST /users/uidA` menyertakan field hantu `isAdmin: true` -> ditolak oleh `keys().hasOnly(...)`.
3. **Unverified Email Write**: `POST /leaderboard/entry1` dengan `email_verified: false` -> ditolak oleh `isVerified()`.
4. **Cross-User Profile Read (PII Leak)**: `GET /users/uidA` oleh `uidB` -> ditolak karena bukan pemilik.
5. **Blanket List on Users/Saves**: `LIST /users` atau `LIST /saves` -> ditolak (`allow list: if false`).
6. **ID Poisoning**: `POST /leaderboard/<200-char-junk-id>` -> ditolak oleh `isValidId(entryId)`.
7. **Leaderboard Score Overflow**: `POST /leaderboard/e1` dengan `finalScore: 99999999999` atau `welfare: 500` -> ditolak oleh batas rentang numerik.
8. **Leaderboard Immutability Tampering**: `UPDATE /leaderboard/e1` untuk mengubah `finalScore` -> ditolak (`allow update: if false`).
9. **Client Timestamp Forgery**: `POST /analytics_events/ev1` dengan `createdAt` masa lalu -> ditolak oleh `incoming().createdAt == request.time`.
10. **Immutable Field Modification on Profile Update**: `UPDATE /users/uidA` mencoba mengubah `createdAt` atau `uid` -> ditolak oleh `affectedKeys().hasOnly(...)` dan pengecekan immutability.
11. **Unbounded Array Resource Exhaustion on Save**: `POST /saves/uidA` dengan 50 item pada `players` -> ditolak oleh `players.size() <= 4`.
12. **Cross-User Analytics List Scraping**: `LIST /analytics_events` tanpa filter `uid == request.auth.uid` -> ditolak oleh `resource.data.uid == request.auth.uid`.
