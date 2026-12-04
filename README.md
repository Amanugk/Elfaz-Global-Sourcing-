# SourceBridge Ethiopia — MVP starter

A mobile-first international sourcing customer portal with an administration dashboard.

## Included in this starter

- Phone + password sign-up/sign-in (no OTP flow in the UI)
- Customer dashboard
- Product request form with photo selection and product URL
- Individual and collective order types
- Order list and status tracking
- Payment receipt upload
- Admin order management, quotation entry, status updates and payment review
- Role field for owner and staff roles
- Installable PWA foundation

## Important scope and safety notes

This is a starter MVP, not a finished production marketplace. It does not yet include live supplier integrations, shipping-rate calculations, real payment gateway integration, group-purchase pooling, automatic 10% commission accounting, push notifications, or a complete staff-management screen.

Product photos selected in the initial request form are uploaded to private storage after the order record is created. Customers can also add another photo from the order card afterwards.

The frontend uses Supabase's public anon/publishable key. Never put a Supabase `service_role` key in frontend code. Database access must be protected by RLS.

Phone/password accounts without phone confirmation are less resistant to fake accounts and abuse. Use rate limits, strong passwords, monitoring, and consider adding verification before handling significant funds. Never rely on a payment screenshot alone as proof of cleared funds: manually verify the transaction in the receiving account.

## Setup

### 1. Install Node.js

Install the current Node.js LTS release from https://nodejs.org/.

### 2. Create Supabase project

Create a free project at https://supabase.com/.

In Supabase:
1. Open **Project Settings → API** and copy Project URL and anon/public key.
2. Open **Authentication → Providers → Phone** and enable phone/password sign-in.
3. Disable phone confirmation if your project settings allow it. This permits password registration without SMS OTP. Supabase settings and policies can change; if Supabase requires phone verification for your project, do not try to bypass it with an insecure workaround.
4. Open **SQL Editor** and run the complete contents of `supabase/schema.sql`.
5. Create a `.env` file by copying `.env.example`, then fill in your project URL and anon/public key.

### 3. Make yourself the owner

Register your account in the app using your phone number. Then run this in Supabase SQL Editor, replacing the sample number with your exact number:

```sql
update public.profiles
set role = 'owner'
where phone = '+2519XXXXXXXX';
```

Check the result:
```sql
select phone, role from public.profiles where phone = '+2519XXXXXXXX';
```

Never share your owner login. Promote staff only after the staff accounts have registered, and assign the least access needed:
- `order_manager`
- `finance`
- `procurement`
- `shipping`
- `support`

### 4. Run locally

Open a terminal in the project folder:

```bash
npm install
npm run dev
```

Open the local URL printed by Vite, usually `http://localhost:5173`.

### 5. Build and publish free

```bash
npm run build
```

This creates a `dist` folder. Deploy the project to Cloudflare Pages:
- Connect your GitHub repository.
- Build command: `npm run build`
- Build output directory: `dist`
- Add `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` as environment variables in Cloudflare Pages.
- Redeploy after adding environment variables.

Use the free `*.pages.dev` address initially. You can connect a custom domain later.

## GitHub upload

1. Create a new empty GitHub repository.
2. Upload all files and folders from this project (not the ZIP file itself).
3. Do not upload your `.env` file. It contains project configuration and should remain local. Add the two Vite variables in Cloudflare Pages settings.
4. In GitHub, use **Add file → Upload files**, or GitHub Desktop if it works on your computer.

## Install on Android

After publishing over HTTPS:
1. Open the website in Chrome on Android.
2. Open the browser menu.
3. Choose **Install app** or **Add to Home screen** (the wording depends on the browser).
4. Launch it from the new home-screen icon.

## Admin dashboard

The first admin screen supports staff roles for basic order operations. This is not yet a complete permission matrix: payment approval is restricted by database policies to owner/admin/finance, while order updates are limited to owner/admin/order manager/procurement/shipping.

To create employee accounts, have each employee register, then assign the appropriate role in Supabase SQL Editor. A dedicated owner-only staff management screen and audit log UI are planned for the next version.

## Troubleshooting

- **"Connect your project database"**: `.env` is missing, values are wrong, or Vite was not restarted after editing `.env`.
- **Signup creates no active session**: phone confirmation may still be enabled in Supabase Auth settings.
- **Permission denied / RLS error**: check that you ran `supabase/schema.sql`, the current user has the intended role, and the policy covers the action.
- **Admin page missing**: promote your account to `owner` using the SQL above, then sign out and back in.
- **Receipt upload fails**: check that the private `payment-receipts` storage bucket and storage policies were created by the SQL.
- **Photo upload fails**: check the private `product-photos` bucket and allowed image type/size.

## Next development milestones

1. Complete photo upload during initial request and add private photo preview.
2. Build a real staff-management page with owner-only role assignment.
3. Add audit logging to every approval and status change.
4. Add commission breakdown and configurable 10% default.
5. Add collective purchase campaigns, minimum quantities and closing dates.
6. Add delivery tracking, supplier management and notifications.
7. Conduct security review and test with dummy data before accepting real customer payments.
