#! /usr/bin/env python3

from pathlib import Path

# Find all Quarto posts and sort filenames descending
posts = sorted(
    Path("posts").glob("*.qmd"),
    key=lambda p: p.name.lower(),
    reverse=True
)

# Generate sidebar YAML
lines = [
    "website:",
    "  sidebar:",
    '    style: "floating"',
    '    contents:',
    '      - section: "Posts"',
    "        contents:"
]

for post in posts:
    lines.append(f'          - "{post.as_posix()}"')

Path("_sidebar-generated.yml").write_text(
    "\n".join(lines) + "\n",
    encoding="utf-8"
)

print(f"Generated sidebar with {len(posts)} posts.")
