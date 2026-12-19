export function runCli(main: () => Promise<void>, fallback?: string) {
  main().catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : fallback ?? error);
    process.exitCode = 1;
  });
}
