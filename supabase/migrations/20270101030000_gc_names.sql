-- An office can correct a general contractor's name, and nothing else about one.
-- gcs_own already keeps the change to the company's own rows.
grant update (name) on table gcs to app_server;
