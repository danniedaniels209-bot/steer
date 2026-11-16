# Keeping STEER awake for free (Render free plan)

Render's free plan puts the server to sleep after 15 minutes with no requests, and gives 750 free server hours a month, shared by all your free services. A whole month awake is about 744 hours, so keeping it awake 24/7 would use almost all of them. Instead, STEER is woken only when it's needed.

## How it works

1. **When someone opens the app**, the app's first request wakes the server. Starting can take up to about a minute; the app shows "Waking STEER up…" and waits.
2. **At night**, a free online timer calls the server every 10 minutes during the night-work window and just before morning briefings.
3. **On waking**, scheduled jobs whose time passed while it slept run straight away, and the night shift continues if the window is open.
4. **When there's nothing to do**, it falls asleep again after 15 minutes.

## Set up the free timer (cron-job.org), about 5 minutes

1. Go to https://cron-job.org and create a free account.
2. Tap **Create cronjob**.
3. **URL:** `https://<your-render-address>/v1/health`
4. **Schedule:** choose "Every 10 minutes", then restrict the hours to your night window plus the briefing time. For example, if users are in Lagos and the night window is 22:00–06:30, use hours 22, 23, 0, 1, 2, 3, 4, 5 and 6 in the Africa/Lagos time zone.
5. Save. The job page shows each call; a green "200" means STEER woke up and answered.

About 9 hours a night plus daytime app use keeps you well inside the 750 free hours.

## Good to know

- If your users span several time zones, widen the hours to cover each group's night window.
- If you later want it always on, a paid always-on instance removes the need for the timer.
- Phones can't be relied on to wake the server at night: phone systems decide when background tasks run, especially on iPhone.
