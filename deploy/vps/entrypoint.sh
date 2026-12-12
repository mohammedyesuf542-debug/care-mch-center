#!/bin/sh
set -eu

node backend/scripts/render-database.js migrate
node backend/prisma/seed.js
exec node backend/src/server.js
