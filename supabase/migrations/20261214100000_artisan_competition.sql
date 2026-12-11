-- ════════════════════════════════════════════════════════════════════════════
-- Artisan Competition — Season 1 (15 Dec 2026 – 15 Mar 2027)
--
-- Runs on the simple competition engine (like Marketplace): missions are
-- completed automatically from real Artisans activity (profile, quotes,
-- completed escrow jobs, reviews), by proof (admin-approved) or by check-in.
-- Leaderboards: overall, by state and by trade (participants.category).
--
-- Safe to run more than once.
-- ════════════════════════════════════════════════════════════════════════════

UPDATE public.competitions
SET status             = 'live',
    season_name        = 'Season 1',
    season_start       = '2026-12-15 00:00:00+01',
    season_end         = '2027-03-15 23:59:59+01',
    leaderboard_groups = '{overall,state,category}',
    description        = 'Set up your artisan profile, complete real paid jobs, collect great reviews and show your best work. Every real job and happy customer earns XP.',
    prize_note         = COALESCE(prize_note, 'Prizes will be announced soon.'),
    updated_at         = now()
WHERE slug = 'artisan';

-- ─── Zones (buildings in the 3D city) ───────────────────────────────────────
INSERT INTO public.competition_zones (competition_id, key, label, description, icon, sort_order)
SELECT c.id, z.key, z.label, z.description, z.icon, z.sort_order
FROM public.competitions c
CROSS JOIN (VALUES
  ('artisan_workshop', 'Your Workshop',    'Set up your artisan profile and show your work.',          'hammer',    1),
  ('artisan_academy',  'Artisan Academy',  'Learn to price, quote and work safely with escrow.',       'book-open', 2),
  ('job_yard',         'Job Yard',         'Send quotes and complete paid jobs for real customers.',   'briefcase', 3),
  ('showcase_arena',   'Showcase Arena',   'Collect great reviews and show your craft.',              'radio',     4),
  ('rewards_hub',      'Rewards Hub',      'Your level, badges and the leaderboard.',                  'trophy',    5)
) AS z(key, label, description, icon, sort_order)
WHERE c.slug = 'artisan'
ON CONFLICT (competition_id, key) DO NOTHING;

-- ─── Missions ───────────────────────────────────────────────────────────────
INSERT INTO public.competition_missions
  (competition_id, key, zone_key, title, description, xp, verification, auto_metric, target, proof_hint, sort_order)
SELECT c.id, m.key, m.zone_key, m.title, m.description, m.xp, m.verification, m.auto_metric, m.target, m.proof_hint, m.sort_order
FROM public.competitions c
CROSS JOIN (VALUES
  ('artisan_profile',   'artisan_workshop', 'Create your artisan profile',
   'Publish a service with at least one photo, a clear description (a full sentence or more) and your state.',
   100,  'auto',    'artisan_profile_complete', 1,  NULL, 1),
  ('work_photos',       'artisan_workshop', 'Show your work in 5 photos',
   'Add five photos of your real work across your services.',
   100,  'auto',    'service_photos',           5,  NULL, 2),
  ('three_services',    'artisan_workshop', 'Offer 3 services',
   'Have three active services customers can hire you for.',
   150,  'auto',    'service_listings_active',  3,  NULL, 3),
  ('artisan_guide',     'artisan_academy',  'Read the artisan guide',
   'Pricing, quoting, staying safe and getting paid through escrow.',
   20,   'checkin', NULL,                       1,  NULL, 4),
  ('first_quote',       'job_yard',         'Send your first quote',
   'Reply to a job request with a clear price and note.',
   100,  'auto',    'artisan_quotes_sent',      1,  NULL, 5),
  ('first_job',         'job_yard',         'Complete your first paid job',
   'Finish a job paid through Hubnovo escrow (₦2,000 or more).',
   300,  'auto',    'artisan_jobs_completed',   1,  NULL, 6),
  ('five_customers',    'job_yard',         'Complete jobs for 5 different customers',
   'Five happy customers, each paid through escrow.',
   800,  'auto',    'artisan_jobs_completed',   5,  NULL, 7),
  ('fifteen_customers', 'job_yard',         'Complete jobs for 15 different customers',
   'Fifteen different customers served this season.',
   2000, 'auto',    'artisan_jobs_completed',   15, NULL, 8),
  ('three_reviews',     'showcase_arena',   'Get 3 great reviews',
   'Three reviews of 4 stars or more on your services, from different customers.',
   300,  'auto',    'good_service_reviews',     3,  NULL, 9),
  ('ten_reviews',       'showcase_arena',   'Get 10 great reviews',
   'Ten reviews of 4 stars or more from different customers.',
   1000, 'auto',    'good_service_reviews',     10, NULL, 10),
  ('before_after',      'showcase_arena',   'Before and after',
   'Share before-and-after photos of a job you did this season.',
   150,  'proof',   NULL,                       1,
   'Upload one image showing the before and after (or paste a link). Ask the customer first and hide faces and addresses.', 11),
  ('testimonial',       'showcase_arena',   'Customer video testimonial',
   'A short video of a happy customer talking about your work.',
   250,  'proof',   NULL,                       1,
   'Upload the video or paste a link. The customer must agree to be filmed and shared.', 12),
  ('show_craft_live',   'showcase_arena',   'Show your craft live',
   'Go live on Hubnovo Livestream and show how you work.',
   150,  'auto',    'live_sessions',            1,  NULL, 13)
) AS m(key, zone_key, title, description, xp, verification, auto_metric, target, proof_hint, sort_order)
WHERE c.slug = 'artisan'
ON CONFLICT (competition_id, key) DO NOTHING;
