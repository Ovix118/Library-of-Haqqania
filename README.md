# Haqqania Library — online catalogue

Next.js 15 static site + Supabase. Urdu-first (RTL) with English.
Full setup steps: see HANDOVER.md in the handover pack. Guide for AI assistants: GEMINI.md.

## Run on a computer (optional, for developers)
    cp .env.example .env.local      # then put your Supabase Project URL + publishable key in it
    npm install
    npm run dev                     # http://localhost:3000
    npm run build                   # static site in out/

## Hosting
Netlify builds from GitHub automatically (settings in netlify.toml).
Set NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY in Netlify environment variables.
netlify/functions/keepalive.mjs runs daily so the free Supabase project does not pause.

## Database
The full schema is 1-database-setup.sql in the handover pack (run once in the Supabase SQL Editor).
Librarian accounts are invite-only: add the email to public.librarian_invites, then create the user in
Supabase > Authentication > Users > Add user.
