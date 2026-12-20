# Arcane MCP Tool Permissions

<!-- Generated from src/catalogue.ts. Do not edit manually. -->

| Tool                    | Group                | Class       | Operation IDs                                             | Required Arcane Permissions              |
| ----------------------- | -------------------- | ----------- | --------------------------------------------------------- | ---------------------------------------- |
| `environment_list`      | `environments`       | read        | `listEnvironments`                                        | _(authenticated)_                        |
| `environment_get`       | `environments`       | read        | `getEnvironment`                                          | `environments:read`                      |
| `version_get`           | `system`             | read        | `getVersion`, `getEnvironmentVersion`                     | `environments:read`                      |
| `container_list`        | `containers`         | read        | `list-containers`                                         | `containers:list`                        |
| `container_get`         | `containers`         | read        | `get-container`                                           | `containers:read`                        |
| `container_counts`      | `containers`         | read        | `container-status-counts`                                 | `containers:list`                        |
| `container_processes`   | `containers`         | read        | `get-container-processes`                                 | `containers:read`                        |
| `container_logs`        | `containers`         | read        | `download-container-logs`                                 | `containers:logs`                        |
| `project_list`          | `projects`           | read        | `list-projects`                                           | `projects:list`                          |
| `project_get`           | `projects`           | read        | `get-project`                                             | `projects:read`                          |
| `project_compose`       | `projects`           | read        | `get-project-compose`                                     | `projects:read`                          |
| `project_runtime`       | `projects`           | read        | `get-project-runtime`                                     | `projects:read`                          |
| `project_counts`        | `projects`           | read        | `get-project-status-counts`                               | `projects:list`                          |
| `project_updates`       | `projects`           | read        | `get-project-updates`                                     | `projects:read`                          |
| `image_list`            | `images`             | read        | `list-images`                                             | `images:list`                            |
| `image_get`             | `images`             | read        | `get-image`                                               | `images:read`                            |
| `image_update_summary`  | `images`             | read        | `get-update-summary`                                      | `image-updates:list`                     |
| `volume_list`           | `volumes`            | read        | `list-volumes`                                            | `volumes:list`                           |
| `volume_get`            | `volumes`            | read        | `get-volume`                                              | `volumes:read`                           |
| `volume_usage`          | `volumes`            | read        | `get-volume-usage`                                        | `volumes:read`                           |
| `network_list`          | `networks`           | read        | `list-networks`                                           | `networks:list`                          |
| `network_get`           | `networks`           | read        | `get-network`                                             | `networks:read`                          |
| `system_docker_info`    | `system`             | read        | `get-docker-info`                                         | `system:read`                            |
| `system_disk_usage`     | `system`             | read        | `df`                                                      | `system:read`                            |
| `activity_list`         | `activities`         | read        | `list-activities`                                         | `activities:list`                        |
| `activity_get`          | `activities`         | read        | `get-activity`                                            | `activities:read`                        |
| `event_list`            | `activities`         | read        | `listRecentEnvironmentEvents`                             | `events:list`                            |
| `vulnerability_summary` | `vulnerabilities`    | read        | `get-environment-vulnerability-summary`                   | `vulnerabilities:list`                   |
| `project_create`        | `projects-write`     | write       | `create-project`, `get-project`                           | `projects:create`, `projects:read`       |
| `project_update`        | `projects-write`     | write       | `get-project-compose`, `update-project`, `get-project`    | `projects:read`, `projects:update`       |
| `project_deploy`        | `projects-write`     | write       | `deploy-project` (action=up), `get-project-runtime`       | `projects:deploy`, `projects:read`       |
| `project_redeploy`      | `projects-write`     | write       | `deploy-project` (action=redeploy), `get-project-runtime` | `projects:deploy`, `projects:read`       |
| `project_pull`          | `projects-write`     | write       | `deploy-project` (action=pull), `get-project-runtime`     | `projects:deploy`, `projects:read`       |
| `project_down`          | `projects-write`     | write       | `project-action` (action=down), `get-project-runtime`     | `projects:down`, `projects:read`         |
| `project_restart`       | `projects-write`     | write       | `project-action` (action=restart), `get-project-runtime`  | `projects:restart`, `projects:read`      |
| `container_start`       | `containers-write`   | write       | `container-action` (action=start), `get-container`        | `containers:start`, `containers:read`    |
| `container_stop`        | `containers-write`   | write       | `container-action` (action=stop), `get-container`         | `containers:stop`, `containers:read`     |
| `container_restart`     | `containers-write`   | write       | `container-action` (action=restart), `get-container`      | `containers:restart`, `containers:read`  |
| `container_redeploy`    | `containers-write`   | write       | `redeploy-container`, `get-container`                     | `containers:redeploy`, `containers:read` |
| `container_create`      | `containers-write`   | write       | `create-container`, `get-container`                       | `containers:create`, `containers:read`   |
| `project_destroy`       | `projects-destroy`   | destructive | `destroy-project`, `get-project`                          | `projects:delete`, `projects:read`       |
| `container_delete`      | `containers-destroy` | destructive | `get-container`, `delete-container`                       | `containers:read`, `containers:delete`   |
