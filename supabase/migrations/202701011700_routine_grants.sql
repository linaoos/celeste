-- The routines trigger checks the schedule as the signed-in user.
-- Those helpers must stay executable after the public revoke.

grant execute on function public.cron_field_matches(text, integer) to authenticated;
grant execute on function public.next_cron_at(text, text, timestamptz) to authenticated;
grant execute on function public.next_rrule_at(text, text, timestamptz) to authenticated;
grant execute on function public.next_routine_at(text, text, timestamptz) to authenticated;
grant execute on function public.routine_interval_ok(text, text) to authenticated;
grant execute on function public.routines_guard() to authenticated;
