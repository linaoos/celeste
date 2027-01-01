-- One-off reminders call next_once_at from invoker triggers and checks.
-- authenticated must be able to execute it, or routine_interval_ok returns false.

grant execute on function public.next_once_at(text, text, timestamptz) to authenticated;
