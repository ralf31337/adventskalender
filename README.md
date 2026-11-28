# Adventskalender

A web advent calendar with 24 doors. Behind each door is a question, and Flocke, an AI Christmas elf running on Ollama, chats with you about it until you find the answer.

The full reference is in [SPEC.md](SPEC.md).

## Install / update

Run this in the directory where the calendar should live:

```bash
curl -fsSL https://raw.githubusercontent.com/ralf31337/adventskalender/main/install.sh | bash
```

To use an image from a fork, prefix `bash` with `GH_OWNER=<owner>`.

Running the same command again updates to the latest image. `.env` and `data/` are kept.

Then open `http://<server>:3024/admin` and **set the admin password right away**. Until it is set, anyone who can reach `/admin` can set it.

The port `3024` is reachable on all network interfaces. If your reverse proxy runs on the same host and the port should not be reachable from outside, set `BIND_ADDRESS=127.0.0.1` in `.env` and run `docker compose up -d`.

## Running below a path

To serve the app at e.g. `https://example.com/adventskalender`, add `BASE_PATH=/adventskalender` to `.env` and run `docker compose up -d`. The reverse proxy must forward the path unchanged, without stripping the prefix. nginx example:

```nginx
location /adventskalender/ {
    proxy_pass http://127.0.0.1:3024;   # no trailing slash, so the path is kept
    proxy_set_header Host $host;
    proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
    proxy_set_header X-Forwarded-Proto $scheme;
    proxy_read_timeout 180s;            # AI replies can take a while
    client_max_body_size 12m;           # background upload
}
```

## Ollama

The default is `host.docker.internal:11434`, which is Ollama running on the Docker host. On Linux, Ollama must listen on all interfaces:

```bash
sudo systemctl edit ollama   # add: Environment="OLLAMA_HOST=0.0.0.0"
sudo systemctl restart ollama
```

Choose the model in the admin section under **KI**. `gpt-oss:20b` works well.

## Testing before December

Add `FAKE_DATE=2026-12-10` to `.env` and run `docker compose up -d`.

## Data

Everything lives in `./data`: `questions.json`, `settings.json`, `admin.json`, `users/`, `uploads/`. Back up this folder.
