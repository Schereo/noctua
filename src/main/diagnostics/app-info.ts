import { app } from 'electron'
import type { ErrorReportEnv } from '@shared/error-log'
import { arch, cpus, platform, release, totalmem } from 'node:os'

/** Version and hardware info for the manifest — without hostname, user or paths. */
export function diagnosticsAppInfo(): Record<string, string | number | boolean | null> {
  const cpu = cpus()
  return {
    appVersion: app.getVersion(),
    packaged: app.isPackaged,
    electron: process.versions.electron ?? null,
    chrome: process.versions.chrome ?? null,
    node: process.versions.node,
    platform: platform(),
    arch: arch(),
    osRelease: release(),
    cpuModel: cpu[0]?.model ?? null,
    cpuCount: cpu.length,
    totalMemGb: Math.round((totalmem() / 1024 ** 3) * 10) / 10
  }
}

/** The few facts a problem report needs (no hardware details). */
export function errorReportEnv(): ErrorReportEnv {
  return {
    appVersion: app.getVersion(),
    electron: process.versions.electron ?? null,
    platform: platform(),
    arch: arch(),
    osRelease: release(),
    packaged: app.isPackaged
  }
}
