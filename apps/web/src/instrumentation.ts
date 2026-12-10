export async function register() {
  if (
    process.env.NEXT_RUNTIME === "nodejs" &&
    process.env.NEXT_PHASE !== "phase-production-build"
  ) {
    const { validateDeploymentConfiguration } = await import("./lib/config/deployment");
    try {
      validateDeploymentConfiguration();
    } catch (error) {
      const message =
        error instanceof Error ? error.message : "Configuración de despliegue inválida.";
      process.stderr.write(`${message}\n`);
      process.exit(1);
    }
  }
}
