-- HerTech: let the server functions (service_role) use the job tables.
-- In this project new tables don't grant service_role access by default, so the server functions
-- (job-from-url, application-from-email, inbound-email) got "permission denied" without this.
-- Already applied on 7 Dec 2026. Safe to re-run.
grant select, insert, update, delete on public.applications, public.career_profiles, public.email_reads, public.url_reads to service_role;
grant usage, select on all sequences in schema public to service_role;
