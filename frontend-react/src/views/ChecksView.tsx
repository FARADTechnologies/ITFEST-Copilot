// Case checks tab: the case guide's control runs, the two-vehicle cases, our own examples
// and the experiment summary, each sent to the API and compared with the expected values.
// A calm test report: one row per check, grouped, numbers tabular.
import { Check, CircleAlert, CircleCheck, LoaderCircle, RotateCw, X } from "lucide-react";
import { Banner } from "@/components/bits";
import { Button } from "@/components/ui/button";
import { CHECK_GROUPS, runChecks, useChecks, useChecksSummary, type CheckLoad, type CheckRow } from "@/lib/checks";
import { clock } from "@/lib/model";
import { loadFleet, loadSingle, setTab, useStore } from "@/lib/store";
import { cn } from "@/lib/utils";

const TAB_NAME = { single: "One vehicle", fleet: "Two vehicles" } as const;

function openScenario(load: CheckLoad) {
  if (load.tab === "single") loadSingle(load.scenario);
  else loadFleet(load.scenario);
  setTab(load.tab);
}

export function ChecksView() {
  const { rows, running, at } = useChecks();
  const { passed, total } = useChecksSummary();
  const detailed = useStore((s) => s.detailed);
  const ran = rows.some((r) => r.status !== "not-run");
  const failed = rows.filter((r) => r.status === "fail" || r.status === "error").length;
  const offline = rows.some((r) => r.offline);

  return (
    <div className="space-y-4">
      <section className="flex flex-wrap items-start gap-x-6 gap-y-3 rounded-lg border bg-card px-5 py-4" data-tour="checks-summary">
        <div className="flex min-w-0 flex-1 gap-3">
          {ran && !failed ? (
            <CircleCheck className="mt-1 size-5 shrink-0 text-run-strong" />
          ) : ran ? (
            <CircleAlert className="mt-1 size-5 shrink-0 text-urgent" />
          ) : running ? (
            <LoaderCircle className="mt-1 size-5 shrink-0 animate-spin text-muted-foreground" />
          ) : null}
          <div className="min-w-0 space-y-1">
            <h2 className="text-lg font-semibold tracking-[-0.01em] tabular-nums">
              {ran ? `${passed} of ${total} match the case guide` : running ? "Running the case checks" : "Not run yet"}
              {ran && failed > 0 && (
                <span className="ml-2 text-sm font-medium text-urgent">
                  {failed} {failed === 1 ? "differs" : "differ"}
                </span>
              )}
            </h2>
            <p className="max-w-3xl text-[13px] text-muted-foreground">
              Each check sends the case guide’s own data to the planner API and compares the response with the expected
              values. Edits in the other tabs and in data/sites.json do not change these checks; the two own examples come
              from data/fleet.json.
            </p>
          </div>
        </div>
        <div className="flex items-center gap-3">
          <span className="text-xs text-muted-foreground tabular-nums" aria-live="polite">
            {running ? "Running…" : at ? `Last run ${clock(at)}` : ""}
          </span>
          <Button variant="outline" size="sm" onClick={() => void runChecks()} disabled={running}>
            <RotateCw className={cn(running && "animate-spin")} />
            Run again
          </Button>
        </div>
      </section>

      {offline && (
        <Banner tone="error">
          <b>The planner is not reachable.</b> Start it with <code className="rounded bg-card px-1">python run.py</code>, then
          run the checks again.
        </Banner>
      )}

      <div className="overflow-x-auto rounded-lg border bg-card">
        <table className="w-full min-w-[760px] table-fixed border-collapse text-[13px]">
          <colgroup>
            <col className="w-[23%]" />
            <col className="w-[29%]" />
            <col />
            <col className="w-[4.5rem]" />
            <col className="w-[4.75rem]" />
          </colgroup>
          <thead>
            <tr className="border-b bg-secondary/60 text-left text-xs text-muted-foreground">
              <th scope="col" className="px-4 py-2 font-medium">Check</th>
              <th scope="col" className="px-3 py-2 font-medium">Expected</th>
              <th scope="col" className="px-3 py-2 font-medium">Actual, from the API</th>
              <th scope="col" className="px-3 py-2 text-center font-medium">Status</th>
              <th scope="col" className="px-3 py-2 font-medium">
                <span className="sr-only">Open in its tab</span>
              </th>
            </tr>
          </thead>
          {CHECK_GROUPS.map((group) => {
            const items = rows.filter((r) => r.group === group);
            if (!items.length) return null;
            const ok = items.filter((r) => r.pass).length;
            return (
              <tbody key={group} className="border-b last:border-b-0">
                <tr className="border-b bg-secondary/30">
                  <th scope="colgroup" colSpan={5} className="px-4 py-1.5 text-left text-xs font-semibold">
                    {group}
                    {ran && (
                      <span className="ml-2 font-normal text-muted-foreground tabular-nums">
                        {ok} of {items.length}
                      </span>
                    )}
                  </th>
                </tr>
                {items.map((r) => (
                  <CheckLine key={r.id} r={r} detailed={detailed} />
                ))}
              </tbody>
            );
          })}
        </table>
      </div>
    </div>
  );
}

function CheckLine({ r, detailed }: { r: CheckRow; detailed: boolean }) {
  return (
    <tr className="border-b align-top last:border-b-0">
      <td className="px-4 py-2.5">
        <div className="font-medium">{r.name}</div>
        {detailed && <div className="mt-0.5 text-xs text-muted-foreground">{r.request}</div>}
        {r.command && (
          <div className="mt-1 text-xs text-muted-foreground">
            Rerun: <code className="rounded bg-secondary px-1 py-0.5 font-mono text-[11px] text-foreground">{r.command}</code>
          </div>
        )}
      </td>
      <td className="px-3 py-2.5 text-foreground/75">{r.expected}</td>
      <td className="px-3 py-2.5">
        {r.status === "not-run" ? (
          <span className="text-muted-foreground">{r.running ? "Waiting for the API…" : "Not run yet"}</span>
        ) : (
          <span className={cn(r.status === "error" ? "text-urgent" : "text-foreground", r.running && "opacity-50")}>{r.actual}</span>
        )}
        {detailed && r.detail.length > 0 && (
          <ul className={cn("mt-1 space-y-0.5 text-xs text-muted-foreground", r.running && "opacity-50")}>
            {r.detail.map((line) => (
              <li key={line}>{line}</li>
            ))}
          </ul>
        )}
      </td>
      <td className="px-3 py-2.5 text-center">
        <Status r={r} />
      </td>
      <td className="px-3 py-2">
        {r.load && (
          <Button
            variant="ghost"
            size="xs"
            onClick={() => openScenario(r.load!)}
            title={`Open this scenario in the ${TAB_NAME[r.load.tab]} tab`}
          >
            Load<span className="sr-only">: {r.name}</span>
          </Button>
        )}
      </td>
    </tr>
  );
}

function Status({ r }: { r: CheckRow }) {
  if (r.status === "not-run") {
    return r.running ? (
      <span className="inline-flex">
        <LoaderCircle className="size-4 animate-spin text-muted-foreground" aria-hidden />
        <span className="sr-only">Running</span>
      </span>
    ) : (
      <span className="text-muted-foreground">
        <span aria-hidden>–</span>
        <span className="sr-only">Not run</span>
      </span>
    );
  }
  const pass = r.status === "pass";
  const label = pass ? "Matches" : r.status === "error" ? "Not checked, the API call failed" : "Differs";
  return (
    <span className={cn("inline-flex", r.running && "opacity-40")} title={label}>
      {pass ? (
        <Check className="size-4 text-run-strong" strokeWidth={2.5} aria-hidden />
      ) : (
        <X className="size-4 text-urgent" strokeWidth={2.5} aria-hidden />
      )}
      <span className="sr-only">{label}</span>
    </span>
  );
}
