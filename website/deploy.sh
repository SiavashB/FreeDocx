#!/bin/sh
set -eu
site_dir=$(pwd -P)
build_dir="$site_dir/../Temp/freedocx-cloudflare/build"
mkdir -p "$build_dir"
cp cloudflare.config.ts package.json "$build_dir/"
node build.mjs "$build_dir"
cd "$build_dir"
exec "$site_dir/node_modules/.bin/cf" deploy --prebuilt "$@"
