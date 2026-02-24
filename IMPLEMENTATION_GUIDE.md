# Bubble Internal Booking Management App — Implementation Guide

## 1) Product scope

This Bubble app is a **private, internal-only desktop-style booking management app** for travel agency staff.

- No public content
- No SEO
- No anonymous access
- Staff usage only (Admin + Staff roles)

## 2) Privacy, security, and access model

### Global privacy defaults

Set the application to be private-by-default:

1. Turn off indexing / SEO in app settings.
2. Do not create any public-facing pages.
3. Add a "user must be logged in" guard on every page except Login.
4. Ensure data types have strict Privacy Rules so records are never exposed publicly.

### Authentication

Implement:

- Email + password login (Bubble native auth)
- Google login (OAuth/Gmail)

Bubble handles password hashing/encryption by default.

### Roles

`User.role` options:

- `Admin`
- `Staff`

Permissions:

- Admin: manage users, view all bookings, access Settings
- Staff: view/edit bookings and clients, no user management

## 3) Database design

Create these data types and fields.

### User

- `name` (text)
- `email` (email)
- `role` (option set: Admin, Staff)

### Client

- `full_name` (text)
- `email` (email)
- `phone` (text)
- `notes` (text)

### Tour

- `tour_name` (text)
- `duration` (text)
- `route` (text)
- `template_itinerary` (text)

### Booking

- `client` (Client)
- `tour` (Tour)
- `start_date` (date)
- `end_date` (date)
- `status` (option set: Pending, Confirmed, Cancelled)
- `notes` (text)

### Confirmation

- `booking` (Booking)
- `itinerary_confirmed` (yes/no)
- `hotel_confirmed` (yes/no)
- `driver_confirmed` (yes/no)
- `transport_confirmed` (yes/no)
- `city_guide_confirmed` (yes/no)

## 4) Core pages (minimal set)

## A. Login Page

Elements:

- Email input
- Password input
- Login button
- "Sign in with Google" button

Workflow:

- Successful login → Dashboard
- If already logged in, auto-redirect to Dashboard

## B. Dashboard

Summary cards:

- Total bookings
- Upcoming tours
- Pending confirmations

Quick actions:

- New booking
- Open bookings list
- Open calendar
- Open clients

## C. Bookings Page

- Repeating group of bookings
- Status filter: Pending / Confirmed / Cancelled
- Search by client/tour
- Click row to navigate to Booking Details

## D. Booking Details Page

Show/edit:

- Client info
- Tour info
- Dates
- Notes

Checklist toggles (yes/no):

- Itinerary confirmed
- Hotel confirmed
- Driver confirmed
- Transport confirmed
- City guide confirmed

## E. Calendar Page

- Calendar view based on booking date range/start date
- Color coding:
  - Green = Confirmed
  - Yellow = Pending
  - Red = Cancelled

## F. Clients Page

- Client list
- Add/edit client form
- Notes field

## G. Settings Page (Admin only)

- User management (add/remove users)
- Manual CSV export buttons
- Backup/status notes and app metadata

## 5) Workflow and authorization rules

### Page guards

For all non-Login pages:

- When Current User is logged out → navigate Login

For Settings page:

- Only show page content if `Current User.role is Admin`
- If Staff enters URL manually, redirect to Dashboard

### User management workflows

Admin-only actions:

- Create user records
- Assign role
- Deactivate/remove users

### Booking workflows

- Create booking
- Update status
- Update notes
- Update checklist booleans

## 6) Privacy Rules (must-have)

Apply strict rules so data is never public.

- **User**: users can view their own profile; Admin can view all users.
- **Client**: only logged-in users can search/view/edit.
- **Tour**: only logged-in users can search/view/edit.
- **Booking**: only logged-in users can search/view/edit.
- **Confirmation**: only logged-in users can search/view/edit.

Additionally:

- Disable all public API/data exposure unless explicitly needed.
- If API is enabled for integrations, enforce token-auth + role checks.

## 7) Real-time behavior

Bubble’s reactive data binding will auto-refresh repeating groups and page elements when data changes.

To ensure near-instant updates:

- Build key lists/cards from dynamic searches
- Avoid caching stale custom states for critical counters
- Use backend workflow only when needed; keep UI bound to live data

## 8) Desktop-style PWA setup

In Bubble settings:

1. Enable PWA support (manifest/service worker)
2. Configure app icon(s)
3. Set display mode to standalone/fullscreen where available
4. Ensure primary workflows are optimized for desktop widths

UX notes:

- Use fixed top/side navigation for desktop feel
- Prefer keyboard-friendly inputs and larger table/list layouts
- No mobile-first optimization required

## 9) Backup and export

- Keep Bubble automatic backups enabled
- Add admin-triggered CSV export actions for key data sets:
  - Bookings
  - Clients
  - Tours
  - Confirmations

## 10) Build checklist

- [ ] Create all required data types and option sets
- [ ] Implement Login page with email/password + Google auth
- [ ] Add authenticated routing guards to all non-login pages
- [ ] Build Dashboard summary cards and quick actions
- [ ] Build Bookings list + filter + details
- [ ] Build confirmation checklist editing
- [ ] Build calendar with status colors
- [ ] Build Clients CRUD page
- [ ] Build Admin-only Settings page + user management + export
- [ ] Configure strict privacy rules for all data types
- [ ] Enable PWA and verify install on Windows + Mac
- [ ] Verify no public access to any app data or pages
