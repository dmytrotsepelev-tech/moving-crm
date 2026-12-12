-- Speed thread: Sales and Dispatch must be fast; Insights/Home figures can be up to an hour old.
select cron.alter_job((select jobid from cron.job where jobname='insights-status-refresh'), schedule := '3 * * * *');
select cron.alter_job((select jobid from cron.job where jobname='insights-meta-refresh'), schedule := '37 * * * *');
select cron.alter_job((select jobid from cron.job where jobname='insights-sent-refresh'), schedule := '50 * * * *');
select cron.alter_job((select jobid from cron.job where jobname='crm-home-refresh'), schedule := '20 * * * *');
