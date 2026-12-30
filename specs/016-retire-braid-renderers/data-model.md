# Renderer inventory

A finding associates a repository-relative source path with a dependency kind and a use group. A file can have several kinds. Report each kind once per file, sorted for review. Group labels indicate where the source lives. A shared file can also run in the Lab or in an export. The inventory is generated on demand and stores no player, mission or runtime state.

Distinguish PixiJS loading, optional host hooks, Lab reads, Canvas 2D contexts, Node rasterization, recorded drawing and native bridge code. Treat a worker fallback as a live dependency. Keep display-only WebGL and ordinary image files outside these categories. Generated project findings use project-relative paths and the group `generated`. Confirm removal by checking call sites, package metadata and clean outputs.
