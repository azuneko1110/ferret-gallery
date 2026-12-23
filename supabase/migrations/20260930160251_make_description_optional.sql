/*
# Make illustration description optional

## Changes
- Alter `illustrations.description` to be nullable (was NOT NULL)
- No data loss — existing rows keep their descriptions
*/

ALTER TABLE illustrations ALTER COLUMN description DROP NOT NULL;
