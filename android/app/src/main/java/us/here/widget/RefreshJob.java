package us.here.widget;

import android.app.job.JobInfo;
import android.app.job.JobParameters;
import android.app.job.JobScheduler;
import android.app.job.JobService;
import android.content.ComponentName;
import android.content.Context;

/** Asks for a new snapshot about every half hour. Phones may stretch that to save battery. */
public final class RefreshJob extends JobService {
    private static final int REGULAR = 1, SOON = 2;

    private static JobInfo.Builder job(Context context, int id) {
        return new JobInfo.Builder(id, new ComponentName(context, RefreshJob.class)).setRequiredNetworkType(JobInfo.NETWORK_TYPE_ANY);
    }
    static void regularly(Context context) {
        JobScheduler jobs = context.getSystemService(JobScheduler.class);
        if (jobs.getPendingJob(REGULAR) == null) jobs.schedule(job(context, REGULAR).setPeriodic(30 * 60000L).build());
    }
    static void soon(Context context, long wait) {
        context.getSystemService(JobScheduler.class).schedule(job(context, SOON).setMinimumLatency(wait).build());
    }
    static void stop(Context context) { context.getSystemService(JobScheduler.class).cancelAll(); }

    @Override public boolean onStartJob(JobParameters which) {
        Context app = getApplicationContext();
        Backend.LINE.execute(() -> {
            Backend.Result result = new Backend(app).refresh();
            PairWidget.show(app);
            jobFinished(which, result == Backend.Result.OFFLINE && which.getJobId() == SOON);
        });
        return true;
    }
    @Override public boolean onStopJob(JobParameters which) { return which.getJobId() == SOON; }
}
