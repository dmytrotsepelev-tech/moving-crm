-- Speed thread: staff requests may run 20 s before the database cancels them (was 8 s); the page also retries a cancelled request once.
alter role authenticated set statement_timeout = '20s';
notify pgrst, 'reload config';
