# Nexus — Internal Team Chat (v5, Production Ready)

A WhatsApp-style PWA for internal company messaging. Vanilla JS + IndexedDB, no build step.

## Run locally
Open the folder in VS Code → install "Live Server" extension → right-click index.html → "Open with Live Server".
Or: `npx serve .`

## Demo logins
- **Admin:** admin@company.com / admin123
- **Admin 2:** raj2@company.com / admin123
- **Employee:** priya@company.com / pass123

## Features
- Email + password login (admin-managed accounts, no OTP)
- Direct messages with request/approve system
- Group chats: admins-only messaging mode, add/remove members, multiple admins
- Edit messages, multi-select (copy / forward / delete)
- Reactions (8 emojis), voice notes, camera capture, gallery, files
- Filter chats: All / Unread / Favourites
- Media size limits: 5 MB images, 25 MB video, 20 MB files
- Media viewed in-app only (no direct download links; files use blob download)
- Admin dashboard: employees with Designation + Department, activate/deactivate,
  reset passwords, download individual user chat, full JSON backup, activity log
- PWA installable + offline support

## Backend
Currently all data is local (IndexedDB, per-device). For real multi-user sync,
connect Firebase or Supabase — ask and this can be wired in.
