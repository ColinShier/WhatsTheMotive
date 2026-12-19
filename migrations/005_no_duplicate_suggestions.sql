-- Stop the same person adding the same suggestion twice.
--
-- Tapping "Add" twice quickly posts the form twice. The app checks for a
-- repeat before inserting, but production runs gunicorn with 2 workers x 8
-- threads, so two simultaneous requests can both pass that check and both
-- insert. Only the database can settle that race.
--
-- Run this once in the Supabase SQL editor.

-- 1. See what duplicates you already have, before changing anything.
--    (Run this on its own first; the index in step 3 cannot be created
--    while any of these remain.)
select room_id,
       participant_name,
       lower(btrim(text))  as normalised,
       count(*)            as copies,
       min(created_at)     as first_added
from   suggestions
group  by room_id, participant_name, lower(btrim(text))
having count(*) > 1
order  by copies desc;

-- 2. Remove the extra copies, keeping the earliest of each group.
--
--    CAUTION: votes.suggestion_id is "on delete cascade", so any votes cast
--    for a deleted copy go with it. That only affects rooms where the bug
--    actually produced a duplicate. Review step 1's output before running
--    this, and skip it if no rows came back.
delete from suggestions s
using (
  select id,
         row_number() over (
           partition by room_id, participant_name, lower(btrim(text))
           order by created_at, id
         ) as n
  from suggestions
) dupes
where s.id = dupes.id
  and dupes.n > 1;

-- 3. Make it impossible from here on.
--    Case- and whitespace-insensitive, matching the app's own comparison.
create unique index if not exists suggestions_no_duplicates
  on suggestions (room_id, participant_name, lower(btrim(text)));

notify pgrst, 'reload schema';
