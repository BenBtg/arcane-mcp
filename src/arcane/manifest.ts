// Generated from the pinned Arcane OpenAPI document. Do not edit.
export interface OperationManifestEntry {
  path: string;
  method: string;
  query: Record<string, { required: boolean; enum?: string[] }>;
}
export const operationManifest: Record<string, OperationManifestEntry> = {
  "downloadAgentMTLSCA": {
    "path": "/agent/mtls/ca",
    "method": "GET",
    "query": {}
  },
  "listEnvironments": {
    "path": "/agents",
    "method": "GET",
    "query": {
      "search": {
        "required": false
      },
      "sort": {
        "required": false
      },
      "order": {
        "required": false
      },
      "type": {
        "required": false
      },
      "start": {
        "required": false
      },
      "limit": {
        "required": false
      }
    }
  },
  "createEnvironment": {
    "path": "/agents",
    "method": "POST",
    "query": {}
  },
  "enroll-agent": {
    "path": "/agents/enroll",
    "method": "POST",
    "query": {}
  },
  "pairEnvironment": {
    "path": "/agents/pair",
    "method": "POST",
    "query": {}
  },
  "deleteEnvironment": {
    "path": "/agents/{id}",
    "method": "DELETE",
    "query": {}
  },
  "getEnvironment": {
    "path": "/agents/{id}",
    "method": "GET",
    "query": {}
  },
  "updateEnvironment": {
    "path": "/agents/{id}",
    "method": "PATCH",
    "query": {}
  },
  "list-activities": {
    "path": "/agents/{id}/activities",
    "method": "GET",
    "query": {
      "search": {
        "required": false
      },
      "sort": {
        "required": false
      },
      "order": {
        "required": false
      },
      "status": {
        "required": false
      },
      "type": {
        "required": false
      },
      "resourceType": {
        "required": false
      },
      "start": {
        "required": false
      },
      "limit": {
        "required": false
      },
      "includeTotal": {
        "required": false
      }
    }
  },
  "clear-activity-history": {
    "path": "/agents/{id}/activities/history",
    "method": "DELETE",
    "query": {}
  },
  "get-activity": {
    "path": "/agents/{id}/activities/{activityId}",
    "method": "GET",
    "query": {
      "limit": {
        "required": false
      }
    }
  },
  "activity-action": {
    "path": "/agents/{id}/activities/{activityId}",
    "method": "POST",
    "query": {
      "action": {
        "required": true,
        "enum": [
          "cancel"
        ]
      },
      "requestedBy": {
        "required": false
      }
    }
  },
  "list-environment-backup-history": {
    "path": "/agents/{id}/backups/history",
    "method": "GET",
    "query": {
      "search": {
        "required": false
      },
      "sort": {
        "required": false
      },
      "order": {
        "required": false
      },
      "type": {
        "required": false
      },
      "resourceType": {
        "required": false
      },
      "start": {
        "required": false
      },
      "limit": {
        "required": false
      },
      "includeTotal": {
        "required": false
      }
    }
  },
  "get-backup-storage-stats": {
    "path": "/agents/{id}/backups/stats",
    "method": "GET",
    "query": {}
  },
  "refresh-backup-storage-stats": {
    "path": "/agents/{id}/backups/stats/refresh",
    "method": "POST",
    "query": {}
  },
  "delete-system-backup": {
    "path": "/agents/{id}/backups/{backupId}",
    "method": "DELETE",
    "query": {}
  },
  "system-backup-action": {
    "path": "/agents/{id}/backups/{backupId}",
    "method": "POST",
    "query": {
      "action": {
        "required": true,
        "enum": [
          "restore",
          "restorefiles"
        ]
      }
    }
  },
  "browse-system-backup-files": {
    "path": "/agents/{id}/backups/{backupId}/files/browse",
    "method": "POST",
    "query": {
      "path": {
        "required": false
      },
      "search": {
        "required": false
      },
      "start": {
        "required": false
      },
      "limit": {
        "required": false
      }
    }
  },
  "upload-system-backup": {
    "path": "/agents/{id}/backups/{backupId}/upload",
    "method": "POST",
    "query": {}
  },
  "get-build-workspace": {
    "path": "/agents/{id}/builds/workspace",
    "method": "GET",
    "query": {}
  },
  "update-build-workspace": {
    "path": "/agents/{id}/builds/workspace",
    "method": "PATCH",
    "query": {}
  },
  "get-build-workspace-file": {
    "path": "/agents/{id}/builds/workspace/file",
    "method": "GET",
    "query": {
      "relativePath": {
        "required": false
      }
    }
  },
  "download-build-workspace-file": {
    "path": "/agents/{id}/builds/workspace/file/download",
    "method": "GET",
    "query": {
      "relativePath": {
        "required": false
      }
    }
  },
  "upload-build-workspace-file": {
    "path": "/agents/{id}/builds/workspace/upload",
    "method": "POST",
    "query": {}
  },
  "list-containers": {
    "path": "/agents/{id}/containers",
    "method": "GET",
    "query": {
      "search": {
        "required": false
      },
      "sort": {
        "required": false
      },
      "order": {
        "required": false
      },
      "groupBy": {
        "required": false
      },
      "updates": {
        "required": false
      },
      "standalone": {
        "required": false
      },
      "label": {
        "required": false
      },
      "status": {
        "required": false
      },
      "start": {
        "required": false
      },
      "limit": {
        "required": false
      },
      "includeInternal": {
        "required": false
      },
      "includeHidden": {
        "required": false
      }
    }
  },
  "create-container": {
    "path": "/agents/{id}/containers",
    "method": "POST",
    "query": {}
  },
  "generate-compose": {
    "path": "/agents/{id}/containers/compose",
    "method": "POST",
    "query": {}
  },
  "container-status-counts": {
    "path": "/agents/{id}/containers/counts",
    "method": "GET",
    "query": {
      "includeInternal": {
        "required": false
      },
      "includeHidden": {
        "required": false
      }
    }
  },
  "get-swarm-task-hostnames": {
    "path": "/agents/{id}/containers/swarm-tasks/hostnames",
    "method": "POST",
    "query": {}
  },
  "delete-container": {
    "path": "/agents/{id}/containers/{containerId}",
    "method": "DELETE",
    "query": {
      "force": {
        "required": false
      },
      "volumes": {
        "required": false
      }
    }
  },
  "get-container": {
    "path": "/agents/{id}/containers/{containerId}",
    "method": "GET",
    "query": {}
  },
  "container-action": {
    "path": "/agents/{id}/containers/{containerId}",
    "method": "POST",
    "query": {
      "action": {
        "required": true,
        "enum": [
          "start",
          "stop",
          "restart",
          "kill",
          "pause",
          "unpause"
        ]
      },
      "signal": {
        "required": false
      }
    }
  },
  "set-container-auto-update": {
    "path": "/agents/{id}/containers/{containerId}/autoupdate",
    "method": "PUT",
    "query": {}
  },
  "commit-container": {
    "path": "/agents/{id}/containers/{containerId}/commit",
    "method": "POST",
    "query": {}
  },
  "get-container-edit-config": {
    "path": "/agents/{id}/containers/{containerId}/config",
    "method": "GET",
    "query": {}
  },
  "edit-container": {
    "path": "/agents/{id}/containers/{containerId}/config",
    "method": "PUT",
    "query": {}
  },
  "download-container-logs": {
    "path": "/agents/{id}/containers/{containerId}/logs/download",
    "method": "GET",
    "query": {}
  },
  "get-container-metrics": {
    "path": "/agents/{id}/containers/{containerId}/metrics",
    "method": "GET",
    "query": {
      "range": {
        "required": false,
        "enum": [
          "1h",
          "6h",
          "24h",
          "7d"
        ]
      }
    }
  },
  "get-container-processes": {
    "path": "/agents/{id}/containers/{containerId}/processes",
    "method": "GET",
    "query": {}
  },
  "redeploy-container": {
    "path": "/agents/{id}/containers/{containerId}/redeploy",
    "method": "POST",
    "query": {}
  },
  "update-container": {
    "path": "/agents/{id}/containers/{containerId}/update",
    "method": "POST",
    "query": {
      "async": {
        "required": false
      }
    }
  },
  "pprof-index": {
    "path": "/agents/{id}/debug/pprof",
    "method": "GET",
    "query": {}
  },
  "pprof-index-slash": {
    "path": "/agents/{id}/debug/pprof/",
    "method": "GET",
    "query": {}
  },
  "pprof-cmdline": {
    "path": "/agents/{id}/debug/pprof/cmdline",
    "method": "GET",
    "query": {}
  },
  "pprof-profile": {
    "path": "/agents/{id}/debug/pprof/profile",
    "method": "GET",
    "query": {
      "seconds": {
        "required": false
      }
    }
  },
  "pprof-symbol": {
    "path": "/agents/{id}/debug/pprof/symbol",
    "method": "GET",
    "query": {}
  },
  "pprof-symbol-lookup": {
    "path": "/agents/{id}/debug/pprof/symbol",
    "method": "POST",
    "query": {}
  },
  "pprof-trace": {
    "path": "/agents/{id}/debug/pprof/trace",
    "method": "GET",
    "query": {
      "seconds": {
        "required": false
      }
    }
  },
  "pprof-named-profile": {
    "path": "/agents/{id}/debug/pprof/{name}",
    "method": "GET",
    "query": {
      "debug": {
        "required": false
      },
      "seconds": {
        "required": false
      }
    }
  },
  "getDeploymentSnippets": {
    "path": "/agents/{id}/deployment",
    "method": "POST",
    "query": {}
  },
  "downloadEnvironmentMTLSBundle": {
    "path": "/agents/{id}/deployment/mtls/bundle",
    "method": "GET",
    "query": {}
  },
  "downloadEnvironmentMTLSFile": {
    "path": "/agents/{id}/deployment/mtls/{fileName}",
    "method": "GET",
    "query": {}
  },
  "get-environment-actor-diagnostics": {
    "path": "/agents/{id}/diagnostics/actors",
    "method": "GET",
    "query": {}
  },
  "get-environment-goroutine-diagnostics": {
    "path": "/agents/{id}/diagnostics/goroutines",
    "method": "GET",
    "query": {}
  },
  "listRecentEnvironmentEvents": {
    "path": "/agents/{id}/events",
    "method": "GET",
    "query": {
      "type": {
        "required": false
      },
      "limit": {
        "required": false
      }
    }
  },
  "waitForEnvironmentChanges": {
    "path": "/agents/{id}/events/changes",
    "method": "GET",
    "query": {
      "epoch": {
        "required": false
      },
      "since": {
        "required": false
      },
      "wait": {
        "required": false
      }
    }
  },
  "listGitOpsSyncs": {
    "path": "/agents/{id}/gitops/syncs",
    "method": "GET",
    "query": {
      "search": {
        "required": false
      },
      "sort": {
        "required": false
      },
      "order": {
        "required": false
      },
      "mode": {
        "required": false
      },
      "projectId": {
        "required": false
      },
      "repositoryId": {
        "required": false
      },
      "autoSync": {
        "required": false
      },
      "start": {
        "required": false
      },
      "limit": {
        "required": false
      }
    }
  },
  "createGitOpsSync": {
    "path": "/agents/{id}/gitops/syncs",
    "method": "POST",
    "query": {}
  },
  "importGitOpsSyncs": {
    "path": "/agents/{id}/gitops/syncs/import",
    "method": "POST",
    "query": {}
  },
  "deleteGitOpsSync": {
    "path": "/agents/{id}/gitops/syncs/{syncId}",
    "method": "DELETE",
    "query": {
      "removeStack": {
        "required": false
      }
    }
  },
  "getGitOpsSync": {
    "path": "/agents/{id}/gitops/syncs/{syncId}",
    "method": "GET",
    "query": {}
  },
  "updateGitOpsSync": {
    "path": "/agents/{id}/gitops/syncs/{syncId}",
    "method": "PATCH",
    "query": {}
  },
  "gitOpsSyncAction": {
    "path": "/agents/{id}/gitops/syncs/{syncId}",
    "method": "POST",
    "query": {
      "action": {
        "required": true,
        "enum": [
          "sync"
        ]
      },
      "changedFilesOnly": {
        "required": false
      }
    }
  },
  "listGitOpsBackupHistory": {
    "path": "/agents/{id}/gitops/syncs/{syncId}/backup/history",
    "method": "GET",
    "query": {
      "limit": {
        "required": false
      }
    }
  },
  "getGitOpsBackupRevision": {
    "path": "/agents/{id}/gitops/syncs/{syncId}/backup/history/{commit}",
    "method": "GET",
    "query": {}
  },
  "previewGitOpsBackup": {
    "path": "/agents/{id}/gitops/syncs/{syncId}/backup/preview",
    "method": "GET",
    "query": {}
  },
  "resolveGitOpsBackupConflict": {
    "path": "/agents/{id}/gitops/syncs/{syncId}/backup/resolve",
    "method": "POST",
    "query": {}
  },
  "browseGitOpsSyncFiles": {
    "path": "/agents/{id}/gitops/syncs/{syncId}/files",
    "method": "GET",
    "query": {
      "path": {
        "required": false
      }
    }
  },
  "getGitOpsSyncStatus": {
    "path": "/agents/{id}/gitops/syncs/{syncId}/status",
    "method": "GET",
    "query": {
      "checkDrift": {
        "required": false
      }
    }
  },
  "list-images": {
    "path": "/agents/{id}/images",
    "method": "GET",
    "query": {
      "search": {
        "required": false
      },
      "sort": {
        "required": false
      },
      "order": {
        "required": false
      },
      "inUse": {
        "required": false
      },
      "updates": {
        "required": false
      },
      "hardened": {
        "required": false
      },
      "label": {
        "required": false
      },
      "start": {
        "required": false
      },
      "limit": {
        "required": false
      }
    }
  },
  "build-image": {
    "path": "/agents/{id}/images/build",
    "method": "POST",
    "query": {}
  },
  "list-image-builds": {
    "path": "/agents/{id}/images/builds",
    "method": "GET",
    "query": {
      "search": {
        "required": false
      },
      "sort": {
        "required": false
      },
      "order": {
        "required": false
      },
      "status": {
        "required": false
      },
      "provider": {
        "required": false
      },
      "start": {
        "required": false
      },
      "limit": {
        "required": false
      },
      "includeTotal": {
        "required": false
      }
    }
  },
  "get-image-build": {
    "path": "/agents/{id}/images/builds/{buildId}",
    "method": "GET",
    "query": {}
  },
  "get-image-usage-counts": {
    "path": "/agents/{id}/images/counts",
    "method": "GET",
    "query": {}
  },
  "list-image-patches": {
    "path": "/agents/{id}/images/patches",
    "method": "GET",
    "query": {
      "search": {
        "required": false
      },
      "sort": {
        "required": false
      },
      "order": {
        "required": false
      },
      "status": {
        "required": false
      },
      "start": {
        "required": false
      },
      "limit": {
        "required": false
      },
      "includeTotal": {
        "required": false
      }
    }
  },
  "list-image-patch-targets": {
    "path": "/agents/{id}/images/patches/targets",
    "method": "GET",
    "query": {
      "search": {
        "required": false
      },
      "sort": {
        "required": false
      },
      "order": {
        "required": false
      },
      "start": {
        "required": false
      },
      "limit": {
        "required": false
      }
    }
  },
  "prune-images": {
    "path": "/agents/{id}/images/prune",
    "method": "POST",
    "query": {
      "dangling": {
        "required": false
      }
    }
  },
  "pull-image": {
    "path": "/agents/{id}/images/pull",
    "method": "POST",
    "query": {}
  },
  "search-images": {
    "path": "/agents/{id}/images/search",
    "method": "GET",
    "query": {
      "term": {
        "required": false
      }
    }
  },
  "check-image-update": {
    "path": "/agents/{id}/images/updates/check",
    "method": "GET",
    "query": {
      "imageRef": {
        "required": false
      }
    }
  },
  "check-images": {
    "path": "/agents/{id}/images/updates/check",
    "method": "POST",
    "query": {
      "action": {
        "required": true,
        "enum": [
          "all",
          "batch"
        ]
      }
    }
  },
  "check-image-update-by-id": {
    "path": "/agents/{id}/images/updates/check/{imageId}",
    "method": "GET",
    "query": {}
  },
  "check-image-update-by-id-post": {
    "path": "/agents/{id}/images/updates/check/{imageId}",
    "method": "POST",
    "query": {}
  },
  "get-update-info-by-refs": {
    "path": "/agents/{id}/images/updates/refs",
    "method": "GET",
    "query": {
      "imageRefs": {
        "required": false
      }
    }
  },
  "get-image-release-notes": {
    "path": "/agents/{id}/images/updates/releasenotes",
    "method": "GET",
    "query": {
      "imageRef": {
        "required": true
      },
      "version": {
        "required": false
      },
      "digest": {
        "required": false
      }
    }
  },
  "get-update-summary": {
    "path": "/agents/{id}/images/updates/summary",
    "method": "GET",
    "query": {}
  },
  "upload-image": {
    "path": "/agents/{id}/images/upload",
    "method": "POST",
    "query": {}
  },
  "get-image-vulnerability-summaries": {
    "path": "/agents/{id}/images/vulnerabilities/summaries",
    "method": "POST",
    "query": {}
  },
  "remove-image": {
    "path": "/agents/{id}/images/{imageId}",
    "method": "DELETE",
    "query": {
      "force": {
        "required": false
      }
    }
  },
  "get-image": {
    "path": "/agents/{id}/images/{imageId}",
    "method": "GET",
    "query": {}
  },
  "patch-image": {
    "path": "/agents/{id}/images/{imageId}/patch",
    "method": "POST",
    "query": {}
  },
  "get-image-vulnerabilities": {
    "path": "/agents/{id}/images/{imageId}/vulnerabilities",
    "method": "GET",
    "query": {}
  },
  "list-image-vulnerabilities": {
    "path": "/agents/{id}/images/{imageId}/vulnerabilities/list",
    "method": "GET",
    "query": {
      "search": {
        "required": false
      },
      "sort": {
        "required": false
      },
      "order": {
        "required": false
      },
      "severity": {
        "required": false
      },
      "start": {
        "required": false
      },
      "limit": {
        "required": false
      }
    }
  },
  "scan-image-vulnerabilities": {
    "path": "/agents/{id}/images/{imageId}/vulnerabilities/scan",
    "method": "POST",
    "query": {}
  },
  "get-image-vulnerability-summary": {
    "path": "/agents/{id}/images/{imageId}/vulnerabilities/summary",
    "method": "GET",
    "query": {}
  },
  "get-image-attestations": {
    "path": "/agents/{id}/images/{name}/attestations",
    "method": "GET",
    "query": {
      "platform": {
        "required": false
      },
      "predicateType": {
        "required": false
      },
      "statement": {
        "required": false
      }
    }
  },
  "export-image": {
    "path": "/agents/{id}/images/{name}/export",
    "method": "GET",
    "query": {}
  },
  "get-image-history": {
    "path": "/agents/{id}/images/{name}/history",
    "method": "GET",
    "query": {}
  },
  "tag-image": {
    "path": "/agents/{id}/images/{name}/tag",
    "method": "POST",
    "query": {}
  },
  "list-jobs": {
    "path": "/agents/{id}/jobs",
    "method": "GET",
    "query": {}
  },
  "get-job-schedules": {
    "path": "/agents/{id}/jobs/schedules",
    "method": "GET",
    "query": {}
  },
  "update-job-schedules": {
    "path": "/agents/{id}/jobs/schedules",
    "method": "PATCH",
    "query": {}
  },
  "job-action": {
    "path": "/agents/{id}/jobs/{jobId}",
    "method": "POST",
    "query": {
      "action": {
        "required": true,
        "enum": [
          "run",
          "restart"
        ]
      }
    }
  },
  "list-job-runs": {
    "path": "/agents/{id}/jobs/{jobId}/runs",
    "method": "GET",
    "query": {
      "page": {
        "required": false
      },
      "limit": {
        "required": false
      }
    }
  },
  "get-job-run": {
    "path": "/agents/{id}/jobs/{jobId}/runs/{runId}",
    "method": "GET",
    "query": {}
  },
  "job-run-action": {
    "path": "/agents/{id}/jobs/{jobId}/runs/{runId}",
    "method": "POST",
    "query": {
      "action": {
        "required": true,
        "enum": [
          "retry",
          "cancel",
          "ack"
        ]
      }
    }
  },
  "get-host-metrics": {
    "path": "/agents/{id}/metrics/host",
    "method": "GET",
    "query": {
      "range": {
        "required": false,
        "enum": [
          "1h",
          "6h",
          "24h",
          "7d"
        ]
      }
    }
  },
  "list-networks": {
    "path": "/agents/{id}/networks",
    "method": "GET",
    "query": {
      "search": {
        "required": false
      },
      "sort": {
        "required": false
      },
      "order": {
        "required": false
      },
      "inUse": {
        "required": false
      },
      "label": {
        "required": false
      },
      "start": {
        "required": false
      },
      "limit": {
        "required": false
      }
    }
  },
  "create-network": {
    "path": "/agents/{id}/networks",
    "method": "POST",
    "query": {}
  },
  "network-counts": {
    "path": "/agents/{id}/networks/counts",
    "method": "GET",
    "query": {}
  },
  "prune-networks": {
    "path": "/agents/{id}/networks/prune",
    "method": "POST",
    "query": {}
  },
  "get-network-topology": {
    "path": "/agents/{id}/networks/topology",
    "method": "GET",
    "query": {}
  },
  "delete-network": {
    "path": "/agents/{id}/networks/{networkId}",
    "method": "DELETE",
    "query": {}
  },
  "get-network": {
    "path": "/agents/{id}/networks/{networkId}",
    "method": "GET",
    "query": {
      "sort": {
        "required": false
      },
      "order": {
        "required": false
      }
    }
  },
  "network-container-action": {
    "path": "/agents/{id}/networks/{networkId}",
    "method": "POST",
    "query": {
      "action": {
        "required": true,
        "enum": [
          "connect",
          "disconnect"
        ]
      }
    }
  },
  "run-podman-autoupdate": {
    "path": "/agents/{id}/podman/autoupdate",
    "method": "POST",
    "query": {}
  },
  "get-podman-info": {
    "path": "/agents/{id}/podman/info",
    "method": "GET",
    "query": {}
  },
  "down-podman-kube": {
    "path": "/agents/{id}/podman/kube/down",
    "method": "POST",
    "query": {}
  },
  "generate-podman-kube": {
    "path": "/agents/{id}/podman/kube/generate",
    "method": "POST",
    "query": {}
  },
  "play-podman-kube": {
    "path": "/agents/{id}/podman/kube/play",
    "method": "POST",
    "query": {}
  },
  "list-podman-pods": {
    "path": "/agents/{id}/podman/pods",
    "method": "GET",
    "query": {
      "search": {
        "required": false
      },
      "sort": {
        "required": false
      },
      "order": {
        "required": false
      },
      "start": {
        "required": false
      },
      "limit": {
        "required": false
      }
    }
  },
  "create-podman-pod": {
    "path": "/agents/{id}/podman/pods",
    "method": "POST",
    "query": {}
  },
  "prune-podman-pods": {
    "path": "/agents/{id}/podman/pods/prune",
    "method": "POST",
    "query": {}
  },
  "get-podman-pod-stats": {
    "path": "/agents/{id}/podman/pods/stats",
    "method": "GET",
    "query": {
      "names": {
        "required": false
      }
    }
  },
  "delete-podman-pod": {
    "path": "/agents/{id}/podman/pods/{podId}",
    "method": "DELETE",
    "query": {
      "force": {
        "required": false
      }
    }
  },
  "get-podman-pod": {
    "path": "/agents/{id}/podman/pods/{podId}",
    "method": "GET",
    "query": {}
  },
  "podman-pod-action": {
    "path": "/agents/{id}/podman/pods/{podId}",
    "method": "POST",
    "query": {
      "action": {
        "required": true,
        "enum": [
          "start",
          "stop",
          "restart",
          "pause",
          "unpause",
          "kill"
        ]
      }
    }
  },
  "get-podman-pod-top": {
    "path": "/agents/{id}/podman/pods/{podId}/top",
    "method": "GET",
    "query": {
      "psArgs": {
        "required": false
      }
    }
  },
  "list-podman-quadlets": {
    "path": "/agents/{id}/podman/quadlets",
    "method": "GET",
    "query": {
      "search": {
        "required": false
      },
      "sort": {
        "required": false
      },
      "order": {
        "required": false
      },
      "name": {
        "required": false
      },
      "status": {
        "required": false
      },
      "start": {
        "required": false
      },
      "limit": {
        "required": false
      }
    }
  },
  "install-podman-quadlet": {
    "path": "/agents/{id}/podman/quadlets",
    "method": "POST",
    "query": {}
  },
  "preview-podman-quadlet": {
    "path": "/agents/{id}/podman/quadlets/tools/preview",
    "method": "POST",
    "query": {
      "intent": {
        "required": true,
        "enum": [
          "create",
          "update"
        ]
      }
    }
  },
  "delete-podman-quadlet": {
    "path": "/agents/{id}/podman/quadlets/{name}",
    "method": "DELETE",
    "query": {}
  },
  "get-podman-quadlet": {
    "path": "/agents/{id}/podman/quadlets/{name}",
    "method": "GET",
    "query": {}
  },
  "podman-quadlet-action": {
    "path": "/agents/{id}/podman/quadlets/{name}",
    "method": "POST",
    "query": {
      "action": {
        "required": true,
        "enum": [
          "start",
          "stop",
          "restart"
        ]
      }
    }
  },
  "update-podman-quadlet": {
    "path": "/agents/{id}/podman/quadlets/{name}",
    "method": "PUT",
    "query": {}
  },
  "get-podman-quadlet-file": {
    "path": "/agents/{id}/podman/quadlets/{name}/file",
    "method": "GET",
    "query": {}
  },
  "podman-quadlet-journal": {
    "path": "/agents/{id}/podman/quadlets/{name}/journal",
    "method": "GET",
    "query": {}
  },
  "list-podman-secrets": {
    "path": "/agents/{id}/podman/secrets",
    "method": "GET",
    "query": {
      "search": {
        "required": false
      },
      "sort": {
        "required": false
      },
      "order": {
        "required": false
      },
      "start": {
        "required": false
      },
      "limit": {
        "required": false
      }
    }
  },
  "create-podman-secret": {
    "path": "/agents/{id}/podman/secrets",
    "method": "POST",
    "query": {}
  },
  "delete-podman-secret": {
    "path": "/agents/{id}/podman/secrets/{secretId}",
    "method": "DELETE",
    "query": {}
  },
  "get-podman-secret": {
    "path": "/agents/{id}/podman/secrets/{secretId}",
    "method": "GET",
    "query": {}
  },
  "update-podman-secret": {
    "path": "/agents/{id}/podman/secrets/{secretId}",
    "method": "PUT",
    "query": {}
  },
  "get-podman-status": {
    "path": "/agents/{id}/podman/status",
    "method": "GET",
    "query": {}
  },
  "list-ports": {
    "path": "/agents/{id}/ports",
    "method": "GET",
    "query": {
      "search": {
        "required": false
      },
      "sort": {
        "required": false
      },
      "order": {
        "required": false
      },
      "start": {
        "required": false
      },
      "limit": {
        "required": false
      }
    }
  },
  "list-projects": {
    "path": "/agents/{id}/projects",
    "method": "GET",
    "query": {
      "search": {
        "required": false
      },
      "sort": {
        "required": false
      },
      "order": {
        "required": false
      },
      "status": {
        "required": false
      },
      "updates": {
        "required": false
      },
      "archived": {
        "required": false
      },
      "tags": {
        "required": false
      },
      "label": {
        "required": false
      },
      "name": {
        "required": false
      },
      "start": {
        "required": false
      },
      "limit": {
        "required": false
      }
    }
  },
  "create-project": {
    "path": "/agents/{id}/projects",
    "method": "POST",
    "query": {}
  },
  "get-project-status-counts": {
    "path": "/agents/{id}/projects/counts",
    "method": "GET",
    "query": {}
  },
  "list-project-directories": {
    "path": "/agents/{id}/projects/directories",
    "method": "GET",
    "query": {
      "view": {
        "required": true,
        "enum": [
          "projects",
          "settings"
        ]
      }
    }
  },
  "import-project-archive": {
    "path": "/agents/{id}/projects/import",
    "method": "POST",
    "query": {
      "attached": {
        "required": false
      }
    }
  },
  "list-project-references": {
    "path": "/agents/{id}/projects/references",
    "method": "GET",
    "query": {}
  },
  "list-project-tags": {
    "path": "/agents/{id}/projects/tags",
    "method": "GET",
    "query": {}
  },
  "destroy-project": {
    "path": "/agents/{id}/projects/{projectId}",
    "method": "DELETE",
    "query": {}
  },
  "get-project": {
    "path": "/agents/{id}/projects/{projectId}",
    "method": "GET",
    "query": {}
  },
  "update-project": {
    "path": "/agents/{id}/projects/{projectId}",
    "method": "PATCH",
    "query": {}
  },
  "project-action": {
    "path": "/agents/{id}/projects/{projectId}",
    "method": "POST",
    "query": {
      "action": {
        "required": true,
        "enum": [
          "down",
          "restart",
          "archive",
          "unarchive",
          "updateservices"
        ]
      },
      "services": {
        "required": false
      }
    }
  },
  "get-project-backup-options": {
    "path": "/agents/{id}/projects/{projectId}/backup-options",
    "method": "GET",
    "query": {}
  },
  "list-project-backups": {
    "path": "/agents/{id}/projects/{projectId}/backups",
    "method": "GET",
    "query": {
      "start": {
        "required": false
      },
      "limit": {
        "required": false
      },
      "includeTotal": {
        "required": false
      }
    }
  },
  "create-project-backup": {
    "path": "/agents/{id}/projects/{projectId}/backups",
    "method": "POST",
    "query": {}
  },
  "get-project-backup-policies": {
    "path": "/agents/{id}/projects/{projectId}/backups/policies",
    "method": "GET",
    "query": {}
  },
  "update-project-backup-policies": {
    "path": "/agents/{id}/projects/{projectId}/backups/policies",
    "method": "PUT",
    "query": {}
  },
  "delete-project-backup": {
    "path": "/agents/{id}/projects/{projectId}/backups/{backupId}",
    "method": "DELETE",
    "query": {}
  },
  "get-project-backup": {
    "path": "/agents/{id}/projects/{projectId}/backups/{backupId}",
    "method": "GET",
    "query": {}
  },
  "restore-project-backup": {
    "path": "/agents/{id}/projects/{projectId}/backups/{backupId}/restore",
    "method": "POST",
    "query": {}
  },
  "restore-project-backup-as-new": {
    "path": "/agents/{id}/projects/{projectId}/backups/{backupId}/restore-as-new",
    "method": "POST",
    "query": {}
  },
  "build-project-images": {
    "path": "/agents/{id}/projects/{projectId}/build",
    "method": "POST",
    "query": {}
  },
  "get-project-compose": {
    "path": "/agents/{id}/projects/{projectId}/compose",
    "method": "GET",
    "query": {}
  },
  "deploy-project": {
    "path": "/agents/{id}/projects/{projectId}/deploy",
    "method": "POST",
    "query": {
      "action": {
        "required": true,
        "enum": [
          "up",
          "redeploy",
          "pull"
        ]
      }
    }
  },
  "get-project-export-options": {
    "path": "/agents/{id}/projects/{projectId}/export",
    "method": "GET",
    "query": {}
  },
  "export-project-archive": {
    "path": "/agents/{id}/projects/{projectId}/export",
    "method": "POST",
    "query": {
      "attached": {
        "required": false
      }
    }
  },
  "run-project-job": {
    "path": "/agents/{id}/projects/{projectId}/jobs/{jobName}/run",
    "method": "POST",
    "query": {}
  },
  "get-project-metrics": {
    "path": "/agents/{id}/projects/{projectId}/metrics",
    "method": "GET",
    "query": {
      "range": {
        "required": false,
        "enum": [
          "1h",
          "6h",
          "24h",
          "7d"
        ]
      }
    }
  },
  "list-project-revisions": {
    "path": "/agents/{id}/projects/{projectId}/revisions",
    "method": "GET",
    "query": {
      "start": {
        "required": false
      },
      "limit": {
        "required": false
      }
    }
  },
  "get-project-revision": {
    "path": "/agents/{id}/projects/{projectId}/revisions/{revisionId}",
    "method": "GET",
    "query": {}
  },
  "get-project-runtime": {
    "path": "/agents/{id}/projects/{projectId}/runtime",
    "method": "GET",
    "query": {}
  },
  "update-project-tag": {
    "path": "/agents/{id}/projects/{projectId}/tags",
    "method": "PATCH",
    "query": {}
  },
  "start-project-transfer": {
    "path": "/agents/{id}/projects/{projectId}/transfer",
    "method": "POST",
    "query": {}
  },
  "preflight-project-transfer": {
    "path": "/agents/{id}/projects/{projectId}/transfer/preflight",
    "method": "POST",
    "query": {}
  },
  "create-project-transfer-resource": {
    "path": "/agents/{id}/projects/{projectId}/transfer/resources",
    "method": "POST",
    "query": {}
  },
  "get-project-updates": {
    "path": "/agents/{id}/projects/{projectId}/updates",
    "method": "GET",
    "query": {}
  },
  "get-project-workspace": {
    "path": "/agents/{id}/projects/{projectId}/workspace",
    "method": "GET",
    "query": {
      "path": {
        "required": false
      }
    }
  },
  "update-project-workspace": {
    "path": "/agents/{id}/projects/{projectId}/workspace",
    "method": "PATCH",
    "query": {}
  },
  "get-project-workspace-file": {
    "path": "/agents/{id}/projects/{projectId}/workspace/file",
    "method": "GET",
    "query": {
      "relativePath": {
        "required": false
      }
    }
  },
  "download-project-workspace-file": {
    "path": "/agents/{id}/projects/{projectId}/workspace/file/download",
    "method": "GET",
    "query": {
      "relativePath": {
        "required": false
      }
    }
  },
  "get-environment-settings": {
    "path": "/agents/{id}/settings",
    "method": "GET",
    "query": {}
  },
  "update-environment-settings": {
    "path": "/agents/{id}/settings",
    "method": "PATCH",
    "query": {}
  },
  "get-public-settings": {
    "path": "/agents/{id}/settings/public",
    "method": "GET",
    "query": {}
  },
  "list-swarm-configs": {
    "path": "/agents/{id}/swarm/configs",
    "method": "GET",
    "query": {
      "search": {
        "required": false
      },
      "sort": {
        "required": false
      },
      "order": {
        "required": false
      },
      "start": {
        "required": false
      },
      "limit": {
        "required": false
      }
    }
  },
  "create-swarm-config": {
    "path": "/agents/{id}/swarm/configs",
    "method": "POST",
    "query": {}
  },
  "delete-swarm-config": {
    "path": "/agents/{id}/swarm/configs/{configId}",
    "method": "DELETE",
    "query": {}
  },
  "get-swarm-config": {
    "path": "/agents/{id}/swarm/configs/{configId}",
    "method": "GET",
    "query": {}
  },
  "update-swarm-config": {
    "path": "/agents/{id}/swarm/configs/{configId}",
    "method": "PUT",
    "query": {}
  },
  "get-swarm-info": {
    "path": "/agents/{id}/swarm/info",
    "method": "GET",
    "query": {}
  },
  "init-swarm": {
    "path": "/agents/{id}/swarm/init",
    "method": "POST",
    "query": {}
  },
  "join-swarm": {
    "path": "/agents/{id}/swarm/join",
    "method": "POST",
    "query": {}
  },
  "join-swarm-environments": {
    "path": "/agents/{id}/swarm/join/agents",
    "method": "POST",
    "query": {}
  },
  "get-swarm-join-candidates": {
    "path": "/agents/{id}/swarm/join/candidates",
    "method": "GET",
    "query": {}
  },
  "get-swarm-join-tokens": {
    "path": "/agents/{id}/swarm/join/tokens",
    "method": "GET",
    "query": {}
  },
  "swarm-join-tokens-action": {
    "path": "/agents/{id}/swarm/join/tokens",
    "method": "POST",
    "query": {
      "action": {
        "required": true,
        "enum": [
          "rotate"
        ]
      }
    }
  },
  "leave-swarm": {
    "path": "/agents/{id}/swarm/leave",
    "method": "POST",
    "query": {}
  },
  "list-swarm-nodes": {
    "path": "/agents/{id}/swarm/nodes",
    "method": "GET",
    "query": {
      "search": {
        "required": false
      },
      "sort": {
        "required": false
      },
      "order": {
        "required": false
      },
      "start": {
        "required": false
      },
      "limit": {
        "required": false
      }
    }
  },
  "reconcile-swarm-node-agents": {
    "path": "/agents/{id}/swarm/nodes/agents/reconcile",
    "method": "POST",
    "query": {}
  },
  "delete-swarm-node": {
    "path": "/agents/{id}/swarm/nodes/{nodeId}",
    "method": "DELETE",
    "query": {
      "force": {
        "required": false
      }
    }
  },
  "get-swarm-node": {
    "path": "/agents/{id}/swarm/nodes/{nodeId}",
    "method": "GET",
    "query": {}
  },
  "update-swarm-node": {
    "path": "/agents/{id}/swarm/nodes/{nodeId}",
    "method": "PATCH",
    "query": {}
  },
  "swarm-node-action": {
    "path": "/agents/{id}/swarm/nodes/{nodeId}",
    "method": "POST",
    "query": {
      "action": {
        "required": true,
        "enum": [
          "promote",
          "demote"
        ]
      }
    }
  },
  "delete-swarm-node-agent-binding": {
    "path": "/agents/{id}/swarm/nodes/{nodeId}/agent/binding",
    "method": "DELETE",
    "query": {}
  },
  "put-swarm-node-agent-binding": {
    "path": "/agents/{id}/swarm/nodes/{nodeId}/agent/binding",
    "method": "PUT",
    "query": {}
  },
  "delete-swarm-node-agent-deployment": {
    "path": "/agents/{id}/swarm/nodes/{nodeId}/agent/deployment",
    "method": "DELETE",
    "query": {}
  },
  "get-swarm-node-agent-deployment": {
    "path": "/agents/{id}/swarm/nodes/{nodeId}/agent/deployment",
    "method": "POST",
    "query": {}
  },
  "list-swarm-node-tasks": {
    "path": "/agents/{id}/swarm/nodes/{nodeId}/tasks",
    "method": "GET",
    "query": {
      "search": {
        "required": false
      },
      "sort": {
        "required": false
      },
      "order": {
        "required": false
      },
      "start": {
        "required": false
      },
      "limit": {
        "required": false
      }
    }
  },
  "list-swarm-secrets": {
    "path": "/agents/{id}/swarm/secrets",
    "method": "GET",
    "query": {
      "search": {
        "required": false
      },
      "sort": {
        "required": false
      },
      "order": {
        "required": false
      },
      "start": {
        "required": false
      },
      "limit": {
        "required": false
      }
    }
  },
  "create-swarm-secret": {
    "path": "/agents/{id}/swarm/secrets",
    "method": "POST",
    "query": {}
  },
  "delete-swarm-secret": {
    "path": "/agents/{id}/swarm/secrets/{secretId}",
    "method": "DELETE",
    "query": {}
  },
  "get-swarm-secret": {
    "path": "/agents/{id}/swarm/secrets/{secretId}",
    "method": "GET",
    "query": {}
  },
  "update-swarm-secret": {
    "path": "/agents/{id}/swarm/secrets/{secretId}",
    "method": "PUT",
    "query": {}
  },
  "list-swarm-services": {
    "path": "/agents/{id}/swarm/services",
    "method": "GET",
    "query": {
      "search": {
        "required": false
      },
      "sort": {
        "required": false
      },
      "order": {
        "required": false
      },
      "start": {
        "required": false
      },
      "limit": {
        "required": false
      }
    }
  },
  "create-swarm-service": {
    "path": "/agents/{id}/swarm/services",
    "method": "POST",
    "query": {}
  },
  "delete-swarm-service": {
    "path": "/agents/{id}/swarm/services/{serviceId}",
    "method": "DELETE",
    "query": {}
  },
  "get-swarm-service": {
    "path": "/agents/{id}/swarm/services/{serviceId}",
    "method": "GET",
    "query": {}
  },
  "scale-swarm-service": {
    "path": "/agents/{id}/swarm/services/{serviceId}",
    "method": "PATCH",
    "query": {}
  },
  "swarm-service-action": {
    "path": "/agents/{id}/swarm/services/{serviceId}",
    "method": "POST",
    "query": {
      "action": {
        "required": true,
        "enum": [
          "rollback",
          "force-update"
        ]
      }
    }
  },
  "update-swarm-service": {
    "path": "/agents/{id}/swarm/services/{serviceId}",
    "method": "PUT",
    "query": {}
  },
  "list-swarm-service-tasks": {
    "path": "/agents/{id}/swarm/services/{serviceId}/tasks",
    "method": "GET",
    "query": {
      "search": {
        "required": false
      },
      "sort": {
        "required": false
      },
      "order": {
        "required": false
      },
      "start": {
        "required": false
      },
      "limit": {
        "required": false
      }
    }
  },
  "update-swarm-spec": {
    "path": "/agents/{id}/swarm/spec",
    "method": "PUT",
    "query": {}
  },
  "list-swarm-stacks": {
    "path": "/agents/{id}/swarm/stacks",
    "method": "GET",
    "query": {
      "search": {
        "required": false
      },
      "sort": {
        "required": false
      },
      "order": {
        "required": false
      },
      "start": {
        "required": false
      },
      "limit": {
        "required": false
      }
    }
  },
  "deploy-swarm-stack": {
    "path": "/agents/{id}/swarm/stacks",
    "method": "POST",
    "query": {}
  },
  "render-swarm-stack-config": {
    "path": "/agents/{id}/swarm/stacks/config/render",
    "method": "POST",
    "query": {}
  },
  "delete-swarm-stack": {
    "path": "/agents/{id}/swarm/stacks/{name}",
    "method": "DELETE",
    "query": {}
  },
  "get-swarm-stack": {
    "path": "/agents/{id}/swarm/stacks/{name}",
    "method": "GET",
    "query": {}
  },
  "down-swarm-stack": {
    "path": "/agents/{id}/swarm/stacks/{name}/down",
    "method": "POST",
    "query": {}
  },
  "force-update-swarm-stack": {
    "path": "/agents/{id}/swarm/stacks/{name}/force-update",
    "method": "POST",
    "query": {}
  },
  "list-swarm-stack-services": {
    "path": "/agents/{id}/swarm/stacks/{name}/services",
    "method": "GET",
    "query": {
      "search": {
        "required": false
      },
      "sort": {
        "required": false
      },
      "order": {
        "required": false
      },
      "start": {
        "required": false
      },
      "limit": {
        "required": false
      }
    }
  },
  "get-swarm-stack-source": {
    "path": "/agents/{id}/swarm/stacks/{name}/source",
    "method": "GET",
    "query": {}
  },
  "update-swarm-stack-source": {
    "path": "/agents/{id}/swarm/stacks/{name}/source",
    "method": "PATCH",
    "query": {}
  },
  "list-swarm-stack-tasks": {
    "path": "/agents/{id}/swarm/stacks/{name}/tasks",
    "method": "GET",
    "query": {
      "search": {
        "required": false
      },
      "sort": {
        "required": false
      },
      "order": {
        "required": false
      },
      "start": {
        "required": false
      },
      "limit": {
        "required": false
      }
    }
  },
  "up-swarm-stack": {
    "path": "/agents/{id}/swarm/stacks/{name}/up",
    "method": "POST",
    "query": {}
  },
  "get-swarm-status": {
    "path": "/agents/{id}/swarm/status",
    "method": "GET",
    "query": {}
  },
  "list-swarm-tasks": {
    "path": "/agents/{id}/swarm/tasks",
    "method": "GET",
    "query": {
      "search": {
        "required": false
      },
      "sort": {
        "required": false
      },
      "order": {
        "required": false
      },
      "start": {
        "required": false
      },
      "limit": {
        "required": false
      }
    }
  },
  "unlock-swarm": {
    "path": "/agents/{id}/swarm/unlock",
    "method": "POST",
    "query": {}
  },
  "get-swarm-unlock-key": {
    "path": "/agents/{id}/swarm/unlock/key",
    "method": "GET",
    "query": {}
  },
  "syncEnvironment": {
    "path": "/agents/{id}/sync",
    "method": "POST",
    "query": {}
  },
  "system-containers-action": {
    "path": "/agents/{id}/system/containers",
    "method": "POST",
    "query": {
      "action": {
        "required": true,
        "enum": [
          "startall",
          "startstopped",
          "stopall"
        ]
      }
    }
  },
  "convert-docker-run": {
    "path": "/agents/{id}/system/convert",
    "method": "POST",
    "query": {}
  },
  "df": {
    "path": "/agents/{id}/system/df",
    "method": "GET",
    "query": {}
  },
  "get-docker-info": {
    "path": "/agents/{id}/system/docker/info",
    "method": "GET",
    "query": {}
  },
  "system-health": {
    "path": "/agents/{id}/system/health",
    "method": "HEAD",
    "query": {}
  },
  "prune-all": {
    "path": "/agents/{id}/system/prune",
    "method": "POST",
    "query": {}
  },
  "get-host-temperatures": {
    "path": "/agents/{id}/system/temperatures",
    "method": "GET",
    "query": {}
  },
  "trigger-upgrade": {
    "path": "/agents/{id}/system/upgrade",
    "method": "POST",
    "query": {}
  },
  "check-upgrade": {
    "path": "/agents/{id}/system/upgrade/check",
    "method": "GET",
    "query": {}
  },
  "start-upgrade-job": {
    "path": "/agents/{id}/system/upgrade/jobs",
    "method": "POST",
    "query": {}
  },
  "get-current-upgrade-job": {
    "path": "/agents/{id}/system/upgrade/jobs/current",
    "method": "GET",
    "query": {}
  },
  "stream-upgrade-progress": {
    "path": "/agents/{id}/system/upgrade/progress",
    "method": "GET",
    "query": {}
  },
  "testConnection": {
    "path": "/agents/{id}/test",
    "method": "POST",
    "query": {}
  },
  "restartEnvironmentTunnel": {
    "path": "/agents/{id}/tunnel/restart",
    "method": "POST",
    "query": {}
  },
  "get-updater-history": {
    "path": "/agents/{id}/updater/history",
    "method": "GET",
    "query": {
      "limit": {
        "required": false
      }
    }
  },
  "get-updater-overview": {
    "path": "/agents/{id}/updater/overview",
    "method": "GET",
    "query": {
      "days": {
        "required": false
      }
    }
  },
  "list-patch-deployments": {
    "path": "/agents/{id}/updater/patches",
    "method": "GET",
    "query": {}
  },
  "decide-patch-deployment": {
    "path": "/agents/{id}/updater/patches/{deploymentId}",
    "method": "POST",
    "query": {
      "action": {
        "required": true,
        "enum": [
          "approve",
          "reject",
          "rollback"
        ]
      }
    }
  },
  "check-project-updates": {
    "path": "/agents/{id}/updater/projects/{projectId}/check",
    "method": "POST",
    "query": {}
  },
  "run-updater": {
    "path": "/agents/{id}/updater/run",
    "method": "POST",
    "query": {
      "automatic": {
        "required": false
      }
    }
  },
  "get-updater-status": {
    "path": "/agents/{id}/updater/status",
    "method": "GET",
    "query": {}
  },
  "create-upload-session": {
    "path": "/agents/{id}/uploads/{kind}",
    "method": "POST",
    "query": {}
  },
  "delete-upload-session": {
    "path": "/agents/{id}/uploads/{kind}/{uploadId}",
    "method": "DELETE",
    "query": {}
  },
  "get-upload-session": {
    "path": "/agents/{id}/uploads/{kind}/{uploadId}",
    "method": "GET",
    "query": {}
  },
  "read-upload-chunk": {
    "path": "/agents/{id}/uploads/{kind}/{uploadId}/chunks/{index}",
    "method": "GET",
    "query": {}
  },
  "upload-chunk": {
    "path": "/agents/{id}/uploads/{kind}/{uploadId}/chunks/{index}",
    "method": "PUT",
    "query": {}
  },
  "download-upload-session": {
    "path": "/agents/{id}/uploads/{kind}/{uploadId}/download",
    "method": "GET",
    "query": {}
  },
  "getEnvironmentVersion": {
    "path": "/agents/{id}/version",
    "method": "GET",
    "query": {}
  },
  "list-volumes": {
    "path": "/agents/{id}/volumes",
    "method": "GET",
    "query": {
      "search": {
        "required": false
      },
      "sort": {
        "required": false
      },
      "order": {
        "required": false
      },
      "inUse": {
        "required": false
      },
      "label": {
        "required": false
      },
      "start": {
        "required": false
      },
      "limit": {
        "required": false
      },
      "includeInternal": {
        "required": false
      }
    }
  },
  "create-volume": {
    "path": "/agents/{id}/volumes",
    "method": "POST",
    "query": {}
  },
  "discover-volume-backups": {
    "path": "/agents/{id}/volumes/backups/discover",
    "method": "POST",
    "query": {}
  },
  "delete-volume-backup": {
    "path": "/agents/{id}/volumes/backups/{backupId}",
    "method": "DELETE",
    "query": {}
  },
  "download-volume-backup": {
    "path": "/agents/{id}/volumes/backups/{backupId}/download",
    "method": "GET",
    "query": {}
  },
  "list-backup-files": {
    "path": "/agents/{id}/volumes/backups/{backupId}/files",
    "method": "GET",
    "query": {}
  },
  "browse-volume-backup-files": {
    "path": "/agents/{id}/volumes/backups/{backupId}/files/browse",
    "method": "GET",
    "query": {
      "path": {
        "required": false
      },
      "search": {
        "required": false
      },
      "start": {
        "required": false
      },
      "limit": {
        "required": false
      }
    }
  },
  "backup-has-path": {
    "path": "/agents/{id}/volumes/backups/{backupId}/files/exists",
    "method": "GET",
    "query": {
      "path": {
        "required": false
      }
    }
  },
  "upload-retained-volume-backup-to-s3": {
    "path": "/agents/{id}/volumes/backups/{backupId}/upload",
    "method": "POST",
    "query": {}
  },
  "get-volume-usage-counts": {
    "path": "/agents/{id}/volumes/counts",
    "method": "GET",
    "query": {
      "includeInternal": {
        "required": false
      }
    }
  },
  "prune-volumes": {
    "path": "/agents/{id}/volumes/prune",
    "method": "POST",
    "query": {}
  },
  "get-volume-sizes": {
    "path": "/agents/{id}/volumes/sizes",
    "method": "GET",
    "query": {}
  },
  "remove-volume": {
    "path": "/agents/{id}/volumes/{volumeName}",
    "method": "DELETE",
    "query": {
      "force": {
        "required": false
      }
    }
  },
  "get-volume": {
    "path": "/agents/{id}/volumes/{volumeName}",
    "method": "GET",
    "query": {}
  },
  "list-volume-backups": {
    "path": "/agents/{id}/volumes/{volumeName}/backups",
    "method": "GET",
    "query": {
      "search": {
        "required": false
      },
      "sort": {
        "required": false
      },
      "order": {
        "required": false
      },
      "type": {
        "required": false
      },
      "start": {
        "required": false
      },
      "limit": {
        "required": false
      },
      "includeTotal": {
        "required": false
      }
    }
  },
  "create-volume-backup": {
    "path": "/agents/{id}/volumes/{volumeName}/backups",
    "method": "POST",
    "query": {}
  },
  "get-volume-backup-policy": {
    "path": "/agents/{id}/volumes/{volumeName}/backups/policy",
    "method": "GET",
    "query": {}
  },
  "update-volume-backup-policy": {
    "path": "/agents/{id}/volumes/{volumeName}/backups/policy",
    "method": "PUT",
    "query": {}
  },
  "upload-volume-backup": {
    "path": "/agents/{id}/volumes/{volumeName}/backups/upload",
    "method": "POST",
    "query": {}
  },
  "volume-backup-action": {
    "path": "/agents/{id}/volumes/{volumeName}/backups/{backupId}",
    "method": "POST",
    "query": {
      "action": {
        "required": true,
        "enum": [
          "restore",
          "restorefiles"
        ]
      }
    }
  },
  "export-volume-archive": {
    "path": "/agents/{id}/volumes/{volumeName}/export",
    "method": "POST",
    "query": {}
  },
  "rename-volume": {
    "path": "/agents/{id}/volumes/{volumeName}/rename",
    "method": "POST",
    "query": {}
  },
  "get-volume-usage": {
    "path": "/agents/{id}/volumes/{volumeName}/usage",
    "method": "GET",
    "query": {}
  },
  "get-volume-workspace": {
    "path": "/agents/{id}/volumes/{volumeName}/workspace",
    "method": "GET",
    "query": {
      "path": {
        "required": false
      }
    }
  },
  "update-volume-workspace": {
    "path": "/agents/{id}/volumes/{volumeName}/workspace",
    "method": "PATCH",
    "query": {}
  },
  "get-volume-workspace-file": {
    "path": "/agents/{id}/volumes/{volumeName}/workspace/file",
    "method": "GET",
    "query": {
      "relativePath": {
        "required": false
      }
    }
  },
  "download-volume-workspace-file": {
    "path": "/agents/{id}/volumes/{volumeName}/workspace/file/download",
    "method": "GET",
    "query": {
      "relativePath": {
        "required": false
      }
    }
  },
  "list-environment-vulnerabilities": {
    "path": "/agents/{id}/vulnerabilities/all",
    "method": "GET",
    "query": {
      "search": {
        "required": false
      },
      "sort": {
        "required": false
      },
      "order": {
        "required": false
      },
      "severity": {
        "required": false
      },
      "imageName": {
        "required": false
      },
      "start": {
        "required": false
      },
      "limit": {
        "required": false
      },
      "ignored": {
        "required": false
      },
      "fixAvailable": {
        "required": false
      }
    }
  },
  "export-environment-vulnerabilities": {
    "path": "/agents/{id}/vulnerabilities/export",
    "method": "GET",
    "query": {
      "search": {
        "required": false
      },
      "sort": {
        "required": false
      },
      "order": {
        "required": false
      },
      "severity": {
        "required": false
      },
      "imageName": {
        "required": false
      },
      "ignored": {
        "required": false
      },
      "fixAvailable": {
        "required": false
      }
    }
  },
  "list-ignored-vulnerabilities": {
    "path": "/agents/{id}/vulnerabilities/ignored",
    "method": "GET",
    "query": {
      "search": {
        "required": false
      },
      "sort": {
        "required": false
      },
      "order": {
        "required": false
      },
      "start": {
        "required": false
      },
      "limit": {
        "required": false
      }
    }
  },
  "ignore-vulnerability": {
    "path": "/agents/{id}/vulnerabilities/ignored",
    "method": "POST",
    "query": {}
  },
  "bulk-ignored-vulnerabilities-action": {
    "path": "/agents/{id}/vulnerabilities/ignored/bulk",
    "method": "POST",
    "query": {
      "action": {
        "required": true,
        "enum": [
          "ignore",
          "unignore"
        ]
      }
    }
  },
  "unignore-vulnerability": {
    "path": "/agents/{id}/vulnerabilities/ignored/{ignoreId}",
    "method": "DELETE",
    "query": {}
  },
  "list-environment-vulnerability-image-options": {
    "path": "/agents/{id}/vulnerabilities/images",
    "method": "GET",
    "query": {
      "severity": {
        "required": false
      }
    }
  },
  "get-environment-vulnerability-overview": {
    "path": "/agents/{id}/vulnerabilities/overview",
    "method": "GET",
    "query": {}
  },
  "get-vulnerability-scanner-status": {
    "path": "/agents/{id}/vulnerabilities/scanner",
    "method": "GET",
    "query": {}
  },
  "get-environment-vulnerability-summary": {
    "path": "/agents/{id}/vulnerabilities/summary",
    "method": "GET",
    "query": {}
  },
  "list-webhooks": {
    "path": "/agents/{id}/webhooks",
    "method": "GET",
    "query": {
      "search": {
        "required": false
      },
      "sort": {
        "required": false
      },
      "order": {
        "required": false
      },
      "start": {
        "required": false
      },
      "limit": {
        "required": false
      }
    }
  },
  "create-webhook": {
    "path": "/agents/{id}/webhooks",
    "method": "POST",
    "query": {}
  },
  "delete-webhook": {
    "path": "/agents/{id}/webhooks/{webhookId}",
    "method": "DELETE",
    "query": {}
  },
  "update-webhook": {
    "path": "/agents/{id}/webhooks/{webhookId}",
    "method": "PATCH",
    "query": {}
  },
  "list-api-keys": {
    "path": "/apikeys",
    "method": "GET",
    "query": {
      "search": {
        "required": false
      },
      "sort": {
        "required": false
      },
      "order": {
        "required": false
      },
      "start": {
        "required": false
      },
      "limit": {
        "required": false
      },
      "expiresWithinDays": {
        "required": false
      }
    }
  },
  "create-api-key": {
    "path": "/apikeys",
    "method": "POST",
    "query": {}
  },
  "delete-api-key": {
    "path": "/apikeys/{id}",
    "method": "DELETE",
    "query": {}
  },
  "get-api-key": {
    "path": "/apikeys/{id}",
    "method": "GET",
    "query": {}
  },
  "update-api-key": {
    "path": "/apikeys/{id}",
    "method": "PATCH",
    "query": {}
  },
  "register-apns-device": {
    "path": "/apns/devices",
    "method": "POST",
    "query": {}
  },
  "delete-apns-device": {
    "path": "/apns/devices/{id}",
    "method": "DELETE",
    "query": {}
  },
  "update-apns-device": {
    "path": "/apns/devices/{id}",
    "method": "PATCH",
    "query": {}
  },
  "apns-device-action": {
    "path": "/apns/devices/{id}",
    "method": "POST",
    "query": {
      "action": {
        "required": true,
        "enum": [
          "test"
        ]
      }
    }
  },
  "create-apns-pairing-token": {
    "path": "/apns/pairing",
    "method": "POST",
    "query": {}
  },
  "get-apns-status": {
    "path": "/apns/status",
    "method": "GET",
    "query": {}
  },
  "delete-favicon": {
    "path": "/app/images/favicon",
    "method": "DELETE",
    "query": {}
  },
  "get-favicon": {
    "path": "/app/images/favicon",
    "method": "GET",
    "query": {}
  },
  "upload-favicon": {
    "path": "/app/images/favicon",
    "method": "PUT",
    "query": {}
  },
  "get-logo": {
    "path": "/app/images/logo",
    "method": "GET",
    "query": {
      "color": {
        "required": false
      },
      "full": {
        "required": false
      },
      "animated": {
        "required": false
      },
      "loop": {
        "required": false
      }
    }
  },
  "delete-logo": {
    "path": "/app/images/logo/{variant}",
    "method": "DELETE",
    "query": {}
  },
  "upload-logo": {
    "path": "/app/images/logo/{variant}",
    "method": "PUT",
    "query": {}
  },
  "get-default-profile": {
    "path": "/app/images/profile",
    "method": "GET",
    "query": {}
  },
  "delete-pwa-icon": {
    "path": "/app/images/pwa",
    "method": "DELETE",
    "query": {}
  },
  "upload-pwa-icon": {
    "path": "/app/images/pwa",
    "method": "PUT",
    "query": {}
  },
  "get-pwa-icon": {
    "path": "/app/images/pwa/{filename}",
    "method": "GET",
    "query": {}
  },
  "getAppVersion": {
    "path": "/app/version",
    "method": "GET",
    "query": {}
  },
  "get-session-bootstrap": {
    "path": "/auth/bootstrap",
    "method": "GET",
    "query": {}
  },
  "login": {
    "path": "/auth/login",
    "method": "POST",
    "query": {}
  },
  "logout": {
    "path": "/auth/logout",
    "method": "POST",
    "query": {}
  },
  "get-current-user": {
    "path": "/auth/me",
    "method": "GET",
    "query": {}
  },
  "list-my-api-keys": {
    "path": "/auth/me/apikeys",
    "method": "GET",
    "query": {}
  },
  "create-my-api-key": {
    "path": "/auth/me/apikeys",
    "method": "POST",
    "query": {}
  },
  "delete-my-api-key": {
    "path": "/auth/me/apikeys/{id}",
    "method": "DELETE",
    "query": {}
  },
  "delete-my-avatar": {
    "path": "/auth/me/avatar",
    "method": "DELETE",
    "query": {}
  },
  "upload-my-avatar": {
    "path": "/auth/me/avatar",
    "method": "POST",
    "query": {}
  },
  "delete-my-backdrop": {
    "path": "/auth/me/backdrop",
    "method": "DELETE",
    "query": {}
  },
  "get-my-backdrop": {
    "path": "/auth/me/backdrop",
    "method": "GET",
    "query": {}
  },
  "upload-my-backdrop": {
    "path": "/auth/me/backdrop",
    "method": "POST",
    "query": {}
  },
  "get-passkey-mfa-status": {
    "path": "/auth/me/mfa",
    "method": "GET",
    "query": {}
  },
  "disable-passkey-mfa": {
    "path": "/auth/me/mfa/disable",
    "method": "POST",
    "query": {}
  },
  "enable-passkey-mfa": {
    "path": "/auth/me/mfa/enable",
    "method": "POST",
    "query": {}
  },
  "regenerate-passkey-recovery-codes": {
    "path": "/auth/me/mfa/recovery",
    "method": "POST",
    "query": {
      "action": {
        "required": true,
        "enum": [
          "regenerate"
        ]
      }
    }
  },
  "list-my-passkeys": {
    "path": "/auth/me/passkeys",
    "method": "GET",
    "query": {}
  },
  "get-passkey-capabilities": {
    "path": "/auth/me/passkeys/capabilities",
    "method": "GET",
    "query": {}
  },
  "begin-passkey-step-up": {
    "path": "/auth/me/passkeys/reauth/begin",
    "method": "POST",
    "query": {}
  },
  "finish-passkey-step-up": {
    "path": "/auth/me/passkeys/reauth/finish",
    "method": "POST",
    "query": {}
  },
  "password-step-up": {
    "path": "/auth/me/passkeys/reauth/password",
    "method": "POST",
    "query": {}
  },
  "begin-passkey-registration": {
    "path": "/auth/me/passkeys/register/begin",
    "method": "POST",
    "query": {}
  },
  "finish-passkey-registration": {
    "path": "/auth/me/passkeys/register/finish",
    "method": "POST",
    "query": {}
  },
  "delete-my-passkey": {
    "path": "/auth/me/passkeys/{id}",
    "method": "DELETE",
    "query": {}
  },
  "rename-my-passkey": {
    "path": "/auth/me/passkeys/{id}",
    "method": "PATCH",
    "query": {}
  },
  "update-my-profile": {
    "path": "/auth/me/profile",
    "method": "PATCH",
    "query": {}
  },
  "begin-passkey-mfa": {
    "path": "/auth/mfa/passkey/begin",
    "method": "POST",
    "query": {}
  },
  "finish-passkey-mfa": {
    "path": "/auth/mfa/passkey/finish",
    "method": "POST",
    "query": {}
  },
  "use-passkey-recovery-code": {
    "path": "/auth/mfa/recovery",
    "method": "POST",
    "query": {}
  },
  "get-passkey-login-availability": {
    "path": "/auth/passkey/login/availability",
    "method": "GET",
    "query": {}
  },
  "begin-passkey-login": {
    "path": "/auth/passkey/login/begin",
    "method": "POST",
    "query": {}
  },
  "finish-passkey-login": {
    "path": "/auth/passkey/login/finish",
    "method": "POST",
    "query": {}
  },
  "exchange-mobile-passkey-login": {
    "path": "/auth/passkey/mobile/exchange",
    "method": "POST",
    "query": {}
  },
  "finish-mobile-passkey-login": {
    "path": "/auth/passkey/mobile/finish",
    "method": "POST",
    "query": {}
  },
  "change-password": {
    "path": "/auth/password",
    "method": "POST",
    "query": {}
  },
  "refresh-token": {
    "path": "/auth/refresh",
    "method": "POST",
    "query": {}
  },
  "logout-all-other-sessions": {
    "path": "/auth/sessions",
    "method": "DELETE",
    "query": {}
  },
  "list-system-backups": {
    "path": "/backups",
    "method": "GET",
    "query": {
      "search": {
        "required": false
      },
      "sort": {
        "required": false
      },
      "order": {
        "required": false
      },
      "start": {
        "required": false
      },
      "limit": {
        "required": false
      },
      "includeTotal": {
        "required": false
      }
    }
  },
  "create-system-backup": {
    "path": "/backups",
    "method": "POST",
    "query": {}
  },
  "discover-system-backups": {
    "path": "/backups/discover",
    "method": "POST",
    "query": {}
  },
  "list-backup-history": {
    "path": "/backups/history",
    "method": "GET",
    "query": {
      "search": {
        "required": false
      },
      "sort": {
        "required": false
      },
      "order": {
        "required": false
      },
      "type": {
        "required": false
      },
      "resourceType": {
        "required": false
      },
      "start": {
        "required": false
      },
      "limit": {
        "required": false
      },
      "includeTotal": {
        "required": false
      }
    }
  },
  "list-system-backup-options": {
    "path": "/backups/options",
    "method": "GET",
    "query": {}
  },
  "get-system-backup-policies": {
    "path": "/backups/policies",
    "method": "GET",
    "query": {}
  },
  "update-system-backup-policies": {
    "path": "/backups/policies",
    "method": "PUT",
    "query": {}
  },
  "get-global-project-backup-config": {
    "path": "/backups/projects/config",
    "method": "GET",
    "query": {}
  },
  "update-global-project-backup-config": {
    "path": "/backups/projects/config",
    "method": "PUT",
    "query": {}
  },
  "discover-project-backups": {
    "path": "/backups/projects/discover",
    "method": "POST",
    "query": {}
  },
  "list-global-project-backup-options": {
    "path": "/backups/projects/options",
    "method": "GET",
    "query": {}
  },
  "run-global-project-backups": {
    "path": "/backups/projects/run",
    "method": "POST",
    "query": {}
  },
  "generate-system-backup-recovery-key": {
    "path": "/backups/recovery/key",
    "method": "POST",
    "query": {
      "action": {
        "required": true,
        "enum": [
          "generate"
        ]
      }
    }
  },
  "set-system-backup-recovery-key": {
    "path": "/backups/recovery/key",
    "method": "PUT",
    "query": {}
  },
  "verify-system-backup-recovery-key": {
    "path": "/backups/recovery/key/verify",
    "method": "POST",
    "query": {}
  },
  "list-s3-destinations": {
    "path": "/backups/s3",
    "method": "GET",
    "query": {
      "search": {
        "required": false
      },
      "sort": {
        "required": false
      },
      "order": {
        "required": false
      },
      "start": {
        "required": false
      },
      "limit": {
        "required": false
      }
    }
  },
  "create-s3-destination": {
    "path": "/backups/s3",
    "method": "POST",
    "query": {}
  },
  "list-all-s3-destinations": {
    "path": "/backups/s3/options",
    "method": "GET",
    "query": {}
  },
  "sync-s3-destinations": {
    "path": "/backups/s3/sync",
    "method": "POST",
    "query": {}
  },
  "test-s3-destination-configuration": {
    "path": "/backups/s3/test",
    "method": "POST",
    "query": {}
  },
  "delete-s3-destination": {
    "path": "/backups/s3/{id}",
    "method": "DELETE",
    "query": {
      "localOnly": {
        "required": false
      }
    }
  },
  "get-s3-destination": {
    "path": "/backups/s3/{id}",
    "method": "GET",
    "query": {}
  },
  "update-s3-destination": {
    "path": "/backups/s3/{id}",
    "method": "PATCH",
    "query": {}
  },
  "s3-destination-action": {
    "path": "/backups/s3/{id}",
    "method": "POST",
    "query": {
      "action": {
        "required": true,
        "enum": [
          "test"
        ]
      }
    }
  },
  "get-s3-destination-usage": {
    "path": "/backups/s3/{id}/usage",
    "method": "GET",
    "query": {}
  },
  "get-system-volume-backup-config": {
    "path": "/backups/volumes/config",
    "method": "GET",
    "query": {}
  },
  "update-system-volume-backup-config": {
    "path": "/backups/volumes/config",
    "method": "PUT",
    "query": {}
  },
  "list-system-volume-backup-options": {
    "path": "/backups/volumes/options",
    "method": "GET",
    "query": {}
  },
  "run-system-volume-backups": {
    "path": "/backups/volumes/run",
    "method": "POST",
    "query": {}
  },
  "list-enrollment-tokens": {
    "path": "/enrollment-tokens",
    "method": "GET",
    "query": {}
  },
  "create-enrollment-token": {
    "path": "/enrollment-tokens",
    "method": "POST",
    "query": {}
  },
  "delete-enrollment-token": {
    "path": "/enrollment-tokens/{id}",
    "method": "DELETE",
    "query": {}
  },
  "get-enrollment-token-secret": {
    "path": "/enrollment-tokens/{id}/token",
    "method": "GET",
    "query": {}
  },
  "deleteEvents": {
    "path": "/events",
    "method": "DELETE",
    "query": {
      "environmentId": {
        "required": false
      }
    }
  },
  "listEvents": {
    "path": "/events",
    "method": "GET",
    "query": {
      "search": {
        "required": false
      },
      "sort": {
        "required": false
      },
      "order": {
        "required": false
      },
      "severity": {
        "required": false
      },
      "type": {
        "required": false
      },
      "environmentId": {
        "required": false
      },
      "start": {
        "required": false
      },
      "limit": {
        "required": false
      },
      "includeTotal": {
        "required": false
      }
    }
  },
  "getEventsByEnvironment": {
    "path": "/events/agent/{environmentId}",
    "method": "GET",
    "query": {
      "search": {
        "required": false
      },
      "sort": {
        "required": false
      },
      "order": {
        "required": false
      },
      "severity": {
        "required": false
      },
      "type": {
        "required": false
      },
      "start": {
        "required": false
      },
      "limit": {
        "required": false
      },
      "includeTotal": {
        "required": false
      }
    }
  },
  "getEventStats": {
    "path": "/events/stats",
    "method": "GET",
    "query": {
      "environmentId": {
        "required": false
      }
    }
  },
  "deleteEvent": {
    "path": "/events/{eventId}",
    "method": "DELETE",
    "query": {}
  },
  "list-federated-credentials": {
    "path": "/federated/credentials",
    "method": "GET",
    "query": {
      "search": {
        "required": false
      },
      "sort": {
        "required": false
      },
      "order": {
        "required": false
      },
      "start": {
        "required": false
      },
      "limit": {
        "required": false
      }
    }
  },
  "create-federated-credential": {
    "path": "/federated/credentials",
    "method": "POST",
    "query": {}
  },
  "delete-federated-credential": {
    "path": "/federated/credentials/{id}",
    "method": "DELETE",
    "query": {}
  },
  "get-federated-credential": {
    "path": "/federated/credentials/{id}",
    "method": "GET",
    "query": {}
  },
  "update-federated-credential": {
    "path": "/federated/credentials/{id}",
    "method": "PATCH",
    "query": {}
  },
  "syncGitRepositories": {
    "path": "/git/repositories/sync",
    "method": "POST",
    "query": {}
  },
  "listGitCredentials": {
    "path": "/gitops/credentials",
    "method": "GET",
    "query": {}
  },
  "createGitCredential": {
    "path": "/gitops/credentials",
    "method": "POST",
    "query": {}
  },
  "deleteGitCredential": {
    "path": "/gitops/credentials/{id}",
    "method": "DELETE",
    "query": {}
  },
  "updateGitCredential": {
    "path": "/gitops/credentials/{id}",
    "method": "PATCH",
    "query": {}
  },
  "listGitRepositories": {
    "path": "/gitops/repositories",
    "method": "GET",
    "query": {
      "search": {
        "required": false
      },
      "sort": {
        "required": false
      },
      "order": {
        "required": false
      },
      "start": {
        "required": false
      },
      "limit": {
        "required": false
      }
    }
  },
  "createGitRepository": {
    "path": "/gitops/repositories",
    "method": "POST",
    "query": {}
  },
  "deleteGitRepository": {
    "path": "/gitops/repositories/{id}",
    "method": "DELETE",
    "query": {}
  },
  "getGitRepository": {
    "path": "/gitops/repositories/{id}",
    "method": "GET",
    "query": {}
  },
  "updateGitRepository": {
    "path": "/gitops/repositories/{id}",
    "method": "PATCH",
    "query": {}
  },
  "gitRepositoryAction": {
    "path": "/gitops/repositories/{id}",
    "method": "POST",
    "query": {
      "action": {
        "required": true,
        "enum": [
          "test"
        ]
      },
      "branch": {
        "required": false
      }
    }
  },
  "listGitRepositoryBranches": {
    "path": "/gitops/repositories/{id}/branches",
    "method": "GET",
    "query": {}
  },
  "browseGitRepositoryFiles": {
    "path": "/gitops/repositories/{id}/files",
    "method": "GET",
    "query": {
      "branch": {
        "required": false
      },
      "path": {
        "required": false
      }
    }
  },
  "list-groups": {
    "path": "/groups",
    "method": "GET",
    "query": {
      "search": {
        "required": false
      },
      "sort": {
        "required": false
      },
      "order": {
        "required": false
      },
      "start": {
        "required": false
      },
      "limit": {
        "required": false
      }
    }
  },
  "create-group": {
    "path": "/groups",
    "method": "POST",
    "query": {}
  },
  "list-group-idp-mappings": {
    "path": "/groups/idp-mappings",
    "method": "GET",
    "query": {
      "groupId": {
        "required": false
      }
    }
  },
  "create-group-idp-mapping": {
    "path": "/groups/idp-mappings",
    "method": "POST",
    "query": {}
  },
  "delete-group-idp-mapping": {
    "path": "/groups/idp-mappings/{id}",
    "method": "DELETE",
    "query": {}
  },
  "delete-group": {
    "path": "/groups/{id}",
    "method": "DELETE",
    "query": {}
  },
  "get-group": {
    "path": "/groups/{id}",
    "method": "GET",
    "query": {}
  },
  "update-group": {
    "path": "/groups/{id}",
    "method": "PATCH",
    "query": {}
  },
  "list-group-members": {
    "path": "/groups/{id}/members",
    "method": "GET",
    "query": {}
  },
  "set-group-members": {
    "path": "/groups/{id}/members",
    "method": "PUT",
    "query": {}
  },
  "list-group-role-assignments": {
    "path": "/groups/{id}/roles",
    "method": "GET",
    "query": {}
  },
  "set-group-role-assignments": {
    "path": "/groups/{id}/roles",
    "method": "PUT",
    "query": {}
  },
  "health-check": {
    "path": "/health",
    "method": "GET",
    "query": {}
  },
  "health-check-head": {
    "path": "/health",
    "method": "HEAD",
    "query": {}
  },
  "health-ready": {
    "path": "/health/ready",
    "method": "GET",
    "query": {}
  },
  "sync-ldap": {
    "path": "/ldap/sync",
    "method": "POST",
    "query": {}
  },
  "dispatch-notification": {
    "path": "/notifications/dispatch",
    "method": "POST",
    "query": {}
  },
  "get-default-email-template": {
    "path": "/notifications/email/template/default",
    "method": "GET",
    "query": {}
  },
  "preview-email-template": {
    "path": "/notifications/email/template/preview",
    "method": "POST",
    "query": {}
  },
  "get-all-notification-settings": {
    "path": "/notifications/settings",
    "method": "GET",
    "query": {}
  },
  "create-or-update-notification-settings": {
    "path": "/notifications/settings",
    "method": "POST",
    "query": {}
  },
  "delete-notification-settings": {
    "path": "/notifications/settings/{provider}",
    "method": "DELETE",
    "query": {}
  },
  "get-notification-settings": {
    "path": "/notifications/settings/{provider}",
    "method": "GET",
    "query": {}
  },
  "notification-settings-action": {
    "path": "/notifications/settings/{provider}",
    "method": "POST",
    "query": {
      "action": {
        "required": true,
        "enum": [
          "test"
        ]
      },
      "type": {
        "required": false
      }
    }
  },
  "handle-oidc-callback": {
    "path": "/oidc/callback",
    "method": "POST",
    "query": {}
  },
  "get-oidc-config": {
    "path": "/oidc/config",
    "method": "GET",
    "query": {}
  },
  "initiate-oidc-device-auth": {
    "path": "/oidc/device/code",
    "method": "POST",
    "query": {}
  },
  "exchange-oidc-device-token": {
    "path": "/oidc/device/token",
    "method": "POST",
    "query": {}
  },
  "list-oidc-role-mappings": {
    "path": "/oidc/mappings",
    "method": "GET",
    "query": {}
  },
  "create-oidc-role-mapping": {
    "path": "/oidc/mappings",
    "method": "POST",
    "query": {}
  },
  "delete-oidc-role-mapping": {
    "path": "/oidc/mappings/{id}",
    "method": "DELETE",
    "query": {}
  },
  "update-oidc-role-mapping": {
    "path": "/oidc/mappings/{id}",
    "method": "PATCH",
    "query": {}
  },
  "get-oidc-status": {
    "path": "/oidc/status",
    "method": "GET",
    "query": {}
  },
  "get-oidc-auth-url": {
    "path": "/oidc/url",
    "method": "POST",
    "query": {}
  },
  "listContainerRegistries": {
    "path": "/registries",
    "method": "GET",
    "query": {
      "search": {
        "required": false
      },
      "sort": {
        "required": false
      },
      "order": {
        "required": false
      },
      "start": {
        "required": false
      },
      "limit": {
        "required": false
      }
    }
  },
  "createContainerRegistry": {
    "path": "/registries",
    "method": "POST",
    "query": {}
  },
  "syncContainerRegistries": {
    "path": "/registries/sync",
    "method": "POST",
    "query": {}
  },
  "getContainerRegistryPullUsage": {
    "path": "/registries/usage",
    "method": "GET",
    "query": {}
  },
  "deleteContainerRegistry": {
    "path": "/registries/{id}",
    "method": "DELETE",
    "query": {}
  },
  "getContainerRegistry": {
    "path": "/registries/{id}",
    "method": "GET",
    "query": {}
  },
  "updateContainerRegistry": {
    "path": "/registries/{id}",
    "method": "PATCH",
    "query": {}
  },
  "containerRegistryAction": {
    "path": "/registries/{id}",
    "method": "POST",
    "query": {
      "action": {
        "required": true,
        "enum": [
          "test"
        ]
      }
    }
  },
  "listContainerRegistryRepositories": {
    "path": "/registries/{id}/repositories",
    "method": "GET",
    "query": {
      "search": {
        "required": false
      },
      "sort": {
        "required": false
      },
      "order": {
        "required": false
      },
      "start": {
        "required": false
      },
      "limit": {
        "required": false
      }
    }
  },
  "deleteContainerRegistryTag": {
    "path": "/registries/{id}/tags",
    "method": "DELETE",
    "query": {
      "repository": {
        "required": true
      },
      "tag": {
        "required": true
      }
    }
  },
  "listContainerRegistryTags": {
    "path": "/registries/{id}/tags",
    "method": "GET",
    "query": {
      "repository": {
        "required": true
      },
      "search": {
        "required": false
      },
      "sort": {
        "required": false
      },
      "order": {
        "required": false
      },
      "start": {
        "required": false
      },
      "limit": {
        "required": false
      }
    }
  },
  "list-roles": {
    "path": "/roles",
    "method": "GET",
    "query": {
      "search": {
        "required": false
      },
      "sort": {
        "required": false
      },
      "order": {
        "required": false
      },
      "start": {
        "required": false
      },
      "limit": {
        "required": false
      }
    }
  },
  "create-role": {
    "path": "/roles",
    "method": "POST",
    "query": {}
  },
  "get-permissions-manifest": {
    "path": "/roles/permissions",
    "method": "GET",
    "query": {}
  },
  "delete-role": {
    "path": "/roles/{id}",
    "method": "DELETE",
    "query": {}
  },
  "get-role": {
    "path": "/roles/{id}",
    "method": "GET",
    "query": {}
  },
  "update-role": {
    "path": "/roles/{id}",
    "method": "PATCH",
    "query": {}
  },
  "search-resources": {
    "path": "/search",
    "method": "GET",
    "query": {
      "query": {
        "required": true
      },
      "environments": {
        "required": false
      },
      "types": {
        "required": false
      },
      "limit": {
        "required": false
      }
    }
  },
  "get-settings": {
    "path": "/settings",
    "method": "GET",
    "query": {}
  },
  "update-settings": {
    "path": "/settings",
    "method": "PATCH",
    "query": {}
  },
  "get-authentication-settings": {
    "path": "/settings/authentication",
    "method": "GET",
    "query": {}
  },
  "update-authentication-settings": {
    "path": "/settings/authentication",
    "method": "PATCH",
    "query": {}
  },
  "get-settings-categories": {
    "path": "/settings/categories",
    "method": "GET",
    "query": {}
  },
  "search-settings": {
    "path": "/settings/search",
    "method": "POST",
    "query": {}
  },
  "streamClient": {
    "path": "/stream",
    "method": "GET",
    "query": {
      "channels": {
        "required": false
      },
      "limit": {
        "required": false
      }
    }
  },
  "get-swarm-node-identity": {
    "path": "/swarm/identity",
    "method": "GET",
    "query": {}
  },
  "listTemplatesPaginated": {
    "path": "/templates",
    "method": "GET",
    "query": {
      "search": {
        "required": false
      },
      "sort": {
        "required": false
      },
      "order": {
        "required": false
      },
      "type": {
        "required": false
      },
      "start": {
        "required": false
      },
      "limit": {
        "required": false
      }
    }
  },
  "createTemplate": {
    "path": "/templates",
    "method": "POST",
    "query": {}
  },
  "getAllTemplates": {
    "path": "/templates/all",
    "method": "GET",
    "query": {}
  },
  "getDefaultTemplates": {
    "path": "/templates/default",
    "method": "GET",
    "query": {}
  },
  "saveDefaultTemplates": {
    "path": "/templates/default",
    "method": "POST",
    "query": {}
  },
  "fetchTemplateRegistry": {
    "path": "/templates/fetch",
    "method": "GET",
    "query": {
      "url": {
        "required": true
      }
    }
  },
  "getTemplateRegistries": {
    "path": "/templates/registries",
    "method": "GET",
    "query": {}
  },
  "createTemplateRegistry": {
    "path": "/templates/registries",
    "method": "POST",
    "query": {}
  },
  "deleteTemplateRegistry": {
    "path": "/templates/registries/{id}",
    "method": "DELETE",
    "query": {}
  },
  "updateTemplateRegistry": {
    "path": "/templates/registries/{id}",
    "method": "PATCH",
    "query": {}
  },
  "deleteTemplate": {
    "path": "/templates/{id}",
    "method": "DELETE",
    "query": {}
  },
  "getTemplate": {
    "path": "/templates/{id}",
    "method": "GET",
    "query": {}
  },
  "updateTemplate": {
    "path": "/templates/{id}",
    "method": "PATCH",
    "query": {}
  },
  "templateAction": {
    "path": "/templates/{id}",
    "method": "POST",
    "query": {
      "action": {
        "required": true,
        "enum": [
          "download"
        ]
      }
    }
  },
  "getTemplateContent": {
    "path": "/templates/{id}/content",
    "method": "GET",
    "query": {}
  },
  "listUsers": {
    "path": "/users",
    "method": "GET",
    "query": {
      "search": {
        "required": false
      },
      "sort": {
        "required": false
      },
      "order": {
        "required": false
      },
      "start": {
        "required": false
      },
      "limit": {
        "required": false
      }
    }
  },
  "createUser": {
    "path": "/users",
    "method": "POST",
    "query": {}
  },
  "deleteUser": {
    "path": "/users/{userId}",
    "method": "DELETE",
    "query": {}
  },
  "getUser": {
    "path": "/users/{userId}",
    "method": "GET",
    "query": {}
  },
  "updateUser": {
    "path": "/users/{userId}",
    "method": "PATCH",
    "query": {}
  },
  "getUserAvatar": {
    "path": "/users/{userId}/avatar",
    "method": "GET",
    "query": {}
  },
  "list-user-role-assignments": {
    "path": "/users/{userId}/roles",
    "method": "GET",
    "query": {}
  },
  "set-user-role-assignments": {
    "path": "/users/{userId}/roles",
    "method": "PUT",
    "query": {}
  },
  "listVariables": {
    "path": "/variables",
    "method": "GET",
    "query": {}
  },
  "createVariable": {
    "path": "/variables",
    "method": "POST",
    "query": {}
  },
  "listProviders": {
    "path": "/variables/providers",
    "method": "GET",
    "query": {}
  },
  "createProvider": {
    "path": "/variables/providers",
    "method": "POST",
    "query": {}
  },
  "listProviderPresets": {
    "path": "/variables/providers/presets",
    "method": "GET",
    "query": {}
  },
  "testProvider": {
    "path": "/variables/providers/test",
    "method": "POST",
    "query": {}
  },
  "validateProviderDefinition": {
    "path": "/variables/providers/validate",
    "method": "POST",
    "query": {}
  },
  "deleteProvider": {
    "path": "/variables/providers/{id}",
    "method": "DELETE",
    "query": {}
  },
  "getProvider": {
    "path": "/variables/providers/{id}",
    "method": "GET",
    "query": {}
  },
  "updateProvider": {
    "path": "/variables/providers/{id}",
    "method": "PATCH",
    "query": {}
  },
  "refreshProvider": {
    "path": "/variables/providers/{id}/refresh",
    "method": "POST",
    "query": {}
  },
  "getVariableSyncStatus": {
    "path": "/variables/sync",
    "method": "GET",
    "query": {}
  },
  "syncVariables": {
    "path": "/variables/sync",
    "method": "POST",
    "query": {}
  },
  "deleteVariable": {
    "path": "/variables/{id}",
    "method": "DELETE",
    "query": {}
  },
  "updateVariable": {
    "path": "/variables/{id}",
    "method": "PATCH",
    "query": {}
  },
  "getVersion": {
    "path": "/version",
    "method": "GET",
    "query": {
      "current": {
        "required": false
      }
    }
  }
};
