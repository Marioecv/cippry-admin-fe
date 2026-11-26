// Data-access layer for the embedding-migration status and the job-schedule
// gates. All routes require a superuser Bearer token (enforced by the backend).
//
//   GET /admin/embedding-migration        -> EmbeddingMigrationStatus
//   PUT /admin/embedding-migration/model  -> {model, confirm?} -> status + extras
//   GET /admin/job-schedule               -> {items: JobScheduleItem[]}
//   PUT /admin/job-schedule/{job_name}    -> JobSchedulePatch -> updated row

import { apiFetch } from "./api";
import type {
  EmbeddingMigrationStatus,
  EmbeddingModelUpdate,
  JobScheduleItem,
  JobSchedulePatch,
} from "./types";

export const emk = {
  migration: ["embedding-migration"] as const,
  jobSchedule: ["job-schedule"] as const,
};

export function getEmbeddingMigrationStatus() {
  return apiFetch<EmbeddingMigrationStatus>("/admin/embedding-migration");
}

/**
 * Request a new required embedding model. To cancel a pending migration the
 * FE sends `model` = the current `active_model`. If the backend cannot verify
 * the model against OpenAI it answers 409 with `requires_confirmation`:
 * resend the same PUT with `confirm: true`.
 */
export function setEmbeddingModel(model: string, confirm = false) {
  return apiFetch<EmbeddingModelUpdate>("/admin/embedding-migration/model", {
    method: "PUT",
    body: confirm ? { model, confirm: true } : { model },
  });
}

export function listJobSchedule() {
  return apiFetch<{ items: JobScheduleItem[] }>("/admin/job-schedule");
}

export function updateJobSchedule(jobName: string, patch: JobSchedulePatch) {
  return apiFetch<JobScheduleItem>(
    `/admin/job-schedule/${encodeURIComponent(jobName)}`,
    { method: "PUT", body: patch }
  );
}
