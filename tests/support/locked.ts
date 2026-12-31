/** What compose.yaml gives the app, so that anything it could not do there fails in the tests first. */
export const lockedLikeCompose = [
  ...["--read-only", "--cap-drop", "ALL", "--security-opt", "no-new-privileges:true", "--pids-limit", "200"],
  ...["--tmpfs", "/tmp:size=256m,mode=1777", "--memory", "1500m", "--memory-swap", "1500m"],
];
