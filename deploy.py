#!/usr/bin/env python3
"""
SFTP deployment tool for Vibe Game Hub and individual projects.

Deploys web code & assets to a remote SFTP directory (default /var/www/html),
either for the whole site (--all), just the hub (--hub), or specific projects
(--project Name1 Name2).

Configuration is loaded (in order of precedence):
  1. CLI flags (--host, --port, --user, --remote-dir)
  2. Environment variables (SFTP_HOST, SFTP_PORT, SFTP_USER, SFTP_PASSWORD, SFTP_REMOTE_DIR)
  3. Local gitignored .deploy.env file in the repo root
  4. Interactive password prompt (getpass) if SFTP_PASSWORD is not set

Usage examples:
    python deploy.py --list
    python deploy.py --check
    python deploy.py --project StrategicConquest --dry-run
    python deploy.py --project StrategicConquest Sudoku --hub
    python deploy.py --all
    python deploy.py --all --force
"""

import argparse
import fnmatch
import getpass
import os
import posixpath
import stat
import sys

ROOT_DIR = os.path.dirname(os.path.abspath(__file__))
DEFAULT_ENV_FILE = os.path.join(ROOT_DIR, ".deploy.env")

EXCLUDED_DIRS = {
    ".git",
    ".idea",
    ".mvn",
    ".venv",
    "__pycache__",
    "node_modules",
    "reference",
    "src",
    "target",
    "tests",
    "turf",
}

EXCLUDED_FILE_PATTERNS = [
    ".deploy.env",
    ".DS_Store",
    ".editorconfig",
    ".env",
    ".env.*",
    ".gitattributes",
    ".gitignore",
    "LICENSE",
    "Thumbs.db",
    "deploy.py",
    "package.json",
    "package-lock.json",
    "server.py",
    "tsconfig.json",
    "*.iml",
    "*.ipr",
    "*.iws",
    "*.lnk",
    "*.log",
    "*.py",
    "*.pyc",
    "*.ser",
    "*.ts",
]

DOC_FILE_PATTERNS = ["*.md"]

ROOT_HUB_FILES = ["vibe.htm"]


def load_env_file(path: str) -> dict[str, str]:
    values: dict[str, str] = {}
    if not os.path.isfile(path):
        return values
    with open(path, "r", encoding="utf-8") as f:
        for raw_line in f:
            line = raw_line.strip()
            if not line or line.startswith("#") or "=" not in line:
                continue
            key, val = line.split("=", 1)
            key = key.strip()
            val = val.strip()
            if len(val) >= 2 and val[0] == val[-1] and val[0] in ("'", '"'):
                val = val[1:-1]
            values[key] = val
    return values


def get_config(args) -> dict:
    env_file = load_env_file(args.env_file)

    def resolve(cli_val, env_key, default=None):
        if cli_val is not None:
            return cli_val
        if env_key in os.environ and os.environ[env_key] != "":
            return os.environ[env_key]
        if env_key in env_file and env_file[env_key] != "":
            return env_file[env_key]
        return default

    host = resolve(args.host, "SFTP_HOST", "endofaroad.com")
    port = int(resolve(args.port, "SFTP_PORT", "8691"))
    user = resolve(args.user, "SFTP_USER", "berniew")
    remote_dir = resolve(args.remote_dir, "SFTP_REMOTE_DIR", "/var/www/html").rstrip("/") or "/"
    password = resolve(None, "SFTP_PASSWORD", None)
    return {
        "host": host,
        "port": port,
        "user": user,
        "password": password,
        "remote_dir": remote_dir,
    }


def is_excluded_file(filename: str, include_docs: bool) -> bool:
    patterns = list(EXCLUDED_FILE_PATTERNS)
    if not include_docs:
        patterns.extend(DOC_FILE_PATTERNS)
    for pat in patterns:
        if fnmatch.fnmatch(filename, pat) or fnmatch.fnmatch(filename.lower(), pat.lower()):
            return True
    return False


def discover_projects() -> list[str]:
    projects = []
    for entry in sorted(os.listdir(ROOT_DIR), key=str.lower):
        if entry in EXCLUDED_DIRS or entry.startswith("."):
            continue
        full = os.path.join(ROOT_DIR, entry)
        if not os.path.isdir(full):
            continue
        # Only list directories that contain at least one deployable file
        has_web = False
        for dirpath, dirnames, filenames in os.walk(full):
            dirnames[:] = [d for d in dirnames if d not in EXCLUDED_DIRS and not d.startswith(".")]
            if any(not is_excluded_file(fn, include_docs=False) for fn in filenames):
                has_web = True
                break
        if has_web:
            projects.append(entry)
    return projects


def collect_project_files(project_name: str, include_docs: bool) -> list[tuple[str, str]]:
    proj_dir = os.path.join(ROOT_DIR, project_name)
    if not os.path.isdir(proj_dir):
        raise FileNotFoundError(f"Project directory not found: {project_name}")
    files: list[tuple[str, str]] = []
    for dirpath, dirnames, filenames in os.walk(proj_dir):
        dirnames[:] = sorted(d for d in dirnames if d not in EXCLUDED_DIRS and not d.startswith("."))
        for fn in sorted(filenames):
            if is_excluded_file(fn, include_docs=include_docs):
                continue
            local_path = os.path.join(dirpath, fn)
            rel_path = os.path.relpath(local_path, ROOT_DIR).replace(os.sep, "/")
            files.append((local_path, rel_path))
    # Also include hub preview screenshots generated by tests in `<Project>/tests/screenshots/`
    shots_dir = os.path.join(proj_dir, "tests", "screenshots")
    if os.path.isdir(shots_dir):
        for fn in sorted(os.listdir(shots_dir)):
            if fn.lower().endswith((".jpg", ".jpeg", ".png", ".webp")):
                local_path = os.path.join(shots_dir, fn)
                if os.path.isfile(local_path):
                    rel_path = os.path.relpath(local_path, ROOT_DIR).replace(os.sep, "/")
                    files.append((local_path, rel_path))
    return files


def collect_hub_files() -> list[tuple[str, str]]:
    files: list[tuple[str, str]] = []
    for fn in ROOT_HUB_FILES:
        local_path = os.path.join(ROOT_DIR, fn)
        if os.path.isfile(local_path):
            files.append((local_path, fn))
    return files


def ensure_remote_dir(sftp, remote_dir: str, created_cache: set[str]):
    if remote_dir in created_cache or remote_dir in ("", "/"):
        return
    parent = posixpath.dirname(remote_dir)
    if parent and parent != remote_dir:
        ensure_remote_dir(sftp, parent, created_cache)
    try:
        st = sftp.stat(remote_dir)
        if not stat.S_ISDIR(st.st_mode):
            raise RuntimeError(f"Remote path exists and is not a directory: {remote_dir}")
    except FileNotFoundError:
        sftp.mkdir(remote_dir)
    created_cache.add(remote_dir)


def connect_sftp(cfg: dict):
    try:
        import paramiko
    except ImportError:
        print(
            "Error: 'paramiko' is required for SFTP deployment.\n"
            "Install it with: python -m pip install paramiko",
            file=sys.stderr,
        )
        sys.exit(1)

    password = cfg["password"]
    if not password:
        password = getpass.getpass(f"SFTP password for {cfg['user']}@{cfg['host']}:{cfg['port']}: ")

    client = paramiko.SSHClient()
    client.set_missing_host_key_policy(paramiko.AutoAddPolicy())
    client.connect(
        hostname=cfg["host"],
        port=cfg["port"],
        username=cfg["user"],
        password=password,
        timeout=15,
        look_for_keys=False,
        allow_agent=False,
    )
    return client, client.open_sftp()


def main():
    parser = argparse.ArgumentParser(
        description="Deploy Vibe Hub and project pages via SFTP.",
        formatter_class=argparse.RawDescriptionHelpFormatter,
    )
    parser.add_argument("--all", action="store_true", help="Deploy vibe.htm and all deployable projects")
    parser.add_argument("--hub", action="store_true", help="Deploy root hub file(s) (vibe.htm)")
    parser.add_argument("--project", "-p", nargs="+", metavar="NAME", help="Deploy one or more project folders")
    parser.add_argument("--list", action="store_true", help="List all deployable project folders and exit")
    parser.add_argument("--check", action="store_true", help="Test SFTP login and list remote directory")
    parser.add_argument("--dry-run", action="store_true", help="Print files to deploy without uploading")
    parser.add_argument("--force", action="store_true", help="Upload all files even if unchanged on remote")
    parser.add_argument("--include-docs", action="store_true", help="Also upload *.md documentation files")
    parser.add_argument("--host", help="Override SFTP host")
    parser.add_argument("--port", type=int, help="Override SFTP port")
    parser.add_argument("--user", help="Override SFTP username")
    parser.add_argument("--remote-dir", help="Override remote target directory (default: /var/www/html)")
    parser.add_argument("--env-file", default=DEFAULT_ENV_FILE, help="Path to .deploy.env file")
    args = parser.parse_args()

    projects = discover_projects()

    if args.list:
        print(f"Deployable projects ({len(projects)}):")
        for p in projects:
            print(f"  - {p}")
        return

    cfg = get_config(args)

    if args.check:
        print(f"Connecting to sftp://{cfg['user']}@{cfg['host']}:{cfg['port']}{cfg['remote_dir']} ...")
        client, sftp = connect_sftp(cfg)
        try:
            entries = sorted(sftp.listdir(cfg["remote_dir"]))
            print(f"Connected! Remote {cfg['remote_dir']} contains {len(entries)} entries:")
            for e in entries[:40]:
                print(f"  {e}")
            if len(entries) > 40:
                print(f"  ... ({len(entries) - 40} more)")
        finally:
            sftp.close()
            client.close()
        return

    if not (args.all or args.hub or args.project):
        parser.print_help()
        sys.exit(2)

    file_list: list[tuple[str, str]] = []
    if args.all or args.hub:
        file_list.extend(collect_hub_files())

    target_projects: list[str] = []
    if args.all:
        target_projects = projects
    elif args.project:
        # Case-insensitive project lookup
        lookup = {p.lower(): p for p in projects}
        for requested in args.project:
            key = requested.strip("/\\").lower()
            if key in lookup:
                target_projects.append(lookup[key])
            elif os.path.isdir(os.path.join(ROOT_DIR, requested)):
                target_projects.append(requested)
            else:
                print(f"Error: unknown project '{requested}'. Run --list to see available projects.", file=sys.stderr)
                sys.exit(1)

    for proj in target_projects:
        file_list.extend(collect_project_files(proj, include_docs=args.include_docs))

    if not file_list:
        print("Nothing to deploy.")
        return

    target_url = f"sftp://{cfg['user']}@{cfg['host']}:{cfg['port']}{cfg['remote_dir']}"
    if args.dry_run:
        print(f"[DRY RUN] Would deploy {len(file_list)} file(s) to {target_url}:")
        for _, rel in file_list:
            print(f"  -> {posixpath.join(cfg['remote_dir'], rel)}")
        return

    print(f"Deploying {len(file_list)} file(s) to {target_url} ...")
    client, sftp = connect_sftp(cfg)
    uploaded = 0
    skipped = 0
    dir_cache: set[str] = set()

    try:
        ensure_remote_dir(sftp, cfg["remote_dir"], dir_cache)
        for local_path, rel_path in file_list:
            remote_path = posixpath.join(cfg["remote_dir"], rel_path)
            remote_parent = posixpath.dirname(remote_path)
            ensure_remote_dir(sftp, remote_parent, dir_cache)

            local_stat = os.stat(local_path)
            should_upload = args.force
            if not should_upload:
                try:
                    remote_stat = sftp.stat(remote_path)
                    if remote_stat.st_size != local_stat.st_size or int(local_stat.st_mtime) > int(remote_stat.st_mtime) + 2:
                        should_upload = True
                except FileNotFoundError:
                    should_upload = True

            if should_upload:
                sftp.put(local_path, remote_path)
                try:
                    sftp.utime(remote_path, (int(local_stat.st_atime), int(local_stat.st_mtime)))
                except OSError:
                    pass
                uploaded += 1
                print(f"  [UPLOAD] {rel_path}")
            else:
                skipped += 1
    finally:
        sftp.close()
        client.close()

    print(f"Done! Uploaded: {uploaded}, Skipped (unchanged): {skipped}.")


if __name__ == "__main__":
    main()
