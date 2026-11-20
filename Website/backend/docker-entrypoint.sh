#!/bin/sh
# Apply migrations and collect static files, then start the given command.
set -e
python manage.py migrate --noinput
python manage.py collectstatic --noinput --verbosity 0
exec "$@"
