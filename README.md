# The Sand Apparel Industry Limited – Inventory (Phase 1, Supabase)

## Setup (about 15 minutes, no command line except step 5)
1. supabase.com > New project (pick a region near you; save the database password).
2. SQL Editor > New query > paste all of sql/schema.sql > Run.
3. Authentication > Users > Add user (your admin email + password, tick "Auto confirm"). Then in SQL Editor run:
   insert into profiles(id,name,role) select id,'Administrator','admin' from auth.users where email='YOUR_EMAIL';
4. Project Settings > API: copy the Project URL and the anon/publishable key into public/config.js (copy config.example.js).
5. Staff management function: install the Supabase CLI, then
   supabase login; supabase link --project-ref YOUR_REF; supabase functions deploy admin-users
   (Alternative: Dashboard > Edge Functions > Create function "admin-users" > paste supabase/functions/admin-users/index.ts > Deploy.)
6. Put the "public" folder online: drag it onto app.netlify.com/drop (or Cloudflare Pages). Open the link and sign in as admin.
Add icon-192.png and icon-512.png to public/ for the install icon.

## Phase 2 (transfers)
After Phase 1 works, run sql/phase2.sql once in the SQL Editor, then re-upload the updated public folder.
Statuses: Awaiting confirmation, Fully received, Discrepancy (needs admin), Resolved, Cancelled.

## Phase 3 (sales, receipts, returns, low-stock alerts)
Run sql/phase3.sql once (after phase2.sql), then re-upload the public folder.

## Phase 4a (reports, weekly closing, Excel/PDF export)
Run sql/phase4.sql once (after phase3.sql), then re-upload the public folder.

## Phase 4b (adjustments, history, price edits, demo data, offline, PWA, APK)
Run sql/phase4b.sql once (after phase4.sql), then re-upload the public folder. For the Android app follow ANDROID_APK_GUIDE.md.

## Phase 5 (staff activity, showroom suspension, receipt image, alerts, password change)
Run sql/phase5.sql once (after phase4b.sql), then re-upload the public folder.
