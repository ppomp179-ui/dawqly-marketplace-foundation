-- F16 read-only extracted Production foundation snapshot.
-- This test compares the repository migrations (when applied to a disposable database)
-- with catalog definitions extracted from Production in explicit READ ONLY transactions.
-- It does not connect to or mutate Production.
-- Run immediately after foundation migration 0001 plus currency-index migration 0006,
-- before secure checkout migration 0002 changes the foundation trigger/function set.
DO $verify$
DECLARE
  v_expected jsonb := $f16_snapshot${
  "tables": [
    {
      "table": "audit_events",
      "rls": true,
      "force_rls": false,
      "columns": [
        {
          "name": "id",
          "type": "bigint",
          "not_null": true,
          "default": null
        },
        {
          "name": "restaurant_id",
          "type": "uuid",
          "not_null": true,
          "default": null
        },
        {
          "name": "actor_user_id",
          "type": "uuid",
          "not_null": false,
          "default": null
        },
        {
          "name": "entity_type",
          "type": "text",
          "not_null": true,
          "default": null
        },
        {
          "name": "entity_id",
          "type": "text",
          "not_null": true,
          "default": null
        },
        {
          "name": "action",
          "type": "text",
          "not_null": true,
          "default": null
        },
        {
          "name": "occurred_at",
          "type": "timestamp with time zone",
          "not_null": true,
          "default": "now()"
        }
      ]
    },
    {
      "table": "branches",
      "rls": true,
      "force_rls": false,
      "columns": [
        {
          "name": "id",
          "type": "uuid",
          "not_null": true,
          "default": "gen_random_uuid()"
        },
        {
          "name": "restaurant_id",
          "type": "uuid",
          "not_null": true,
          "default": null
        },
        {
          "name": "name_ar",
          "type": "text",
          "not_null": true,
          "default": null
        },
        {
          "name": "name_en",
          "type": "text",
          "not_null": true,
          "default": null
        },
        {
          "name": "public_address_ar",
          "type": "text",
          "not_null": true,
          "default": "''::text"
        },
        {
          "name": "public_address_en",
          "type": "text",
          "not_null": true,
          "default": "''::text"
        },
        {
          "name": "timezone",
          "type": "text",
          "not_null": true,
          "default": "'Asia/Gaza'::text"
        },
        {
          "name": "is_published",
          "type": "boolean",
          "not_null": true,
          "default": "false"
        },
        {
          "name": "created_at",
          "type": "timestamp with time zone",
          "not_null": true,
          "default": "now()"
        },
        {
          "name": "updated_at",
          "type": "timestamp with time zone",
          "not_null": true,
          "default": "now()"
        }
      ]
    },
    {
      "table": "business_hours",
      "rls": true,
      "force_rls": false,
      "columns": [
        {
          "name": "id",
          "type": "uuid",
          "not_null": true,
          "default": "gen_random_uuid()"
        },
        {
          "name": "restaurant_id",
          "type": "uuid",
          "not_null": true,
          "default": null
        },
        {
          "name": "branch_id",
          "type": "uuid",
          "not_null": true,
          "default": null
        },
        {
          "name": "weekday",
          "type": "smallint",
          "not_null": true,
          "default": null
        },
        {
          "name": "opens_at",
          "type": "time without time zone",
          "not_null": true,
          "default": null
        },
        {
          "name": "closes_at",
          "type": "time without time zone",
          "not_null": true,
          "default": null
        },
        {
          "name": "closes_next_day",
          "type": "boolean",
          "not_null": true,
          "default": "false"
        },
        {
          "name": "is_published",
          "type": "boolean",
          "not_null": true,
          "default": "false"
        },
        {
          "name": "created_at",
          "type": "timestamp with time zone",
          "not_null": true,
          "default": "now()"
        },
        {
          "name": "updated_at",
          "type": "timestamp with time zone",
          "not_null": true,
          "default": "now()"
        }
      ]
    },
    {
      "table": "categories",
      "rls": true,
      "force_rls": false,
      "columns": [
        {
          "name": "id",
          "type": "uuid",
          "not_null": true,
          "default": "gen_random_uuid()"
        },
        {
          "name": "restaurant_id",
          "type": "uuid",
          "not_null": true,
          "default": null
        },
        {
          "name": "name_ar",
          "type": "text",
          "not_null": true,
          "default": null
        },
        {
          "name": "name_en",
          "type": "text",
          "not_null": true,
          "default": null
        },
        {
          "name": "sort_order",
          "type": "integer",
          "not_null": true,
          "default": "0"
        },
        {
          "name": "is_published",
          "type": "boolean",
          "not_null": true,
          "default": "false"
        },
        {
          "name": "created_at",
          "type": "timestamp with time zone",
          "not_null": true,
          "default": "now()"
        },
        {
          "name": "updated_at",
          "type": "timestamp with time zone",
          "not_null": true,
          "default": "now()"
        }
      ]
    },
    {
      "table": "currencies",
      "rls": true,
      "force_rls": false,
      "columns": [
        {
          "name": "code",
          "type": "text",
          "not_null": true,
          "default": null
        },
        {
          "name": "minor_units",
          "type": "smallint",
          "not_null": true,
          "default": null
        }
      ]
    },
    {
      "table": "delivery_zones",
      "rls": true,
      "force_rls": false,
      "columns": [
        {
          "name": "id",
          "type": "uuid",
          "not_null": true,
          "default": "gen_random_uuid()"
        },
        {
          "name": "restaurant_id",
          "type": "uuid",
          "not_null": true,
          "default": null
        },
        {
          "name": "branch_id",
          "type": "uuid",
          "not_null": true,
          "default": null
        },
        {
          "name": "name_ar",
          "type": "text",
          "not_null": true,
          "default": null
        },
        {
          "name": "name_en",
          "type": "text",
          "not_null": true,
          "default": null
        },
        {
          "name": "delivery_fee",
          "type": "numeric(19,4)",
          "not_null": true,
          "default": null
        },
        {
          "name": "minimum_order",
          "type": "numeric(19,4)",
          "not_null": true,
          "default": "0"
        },
        {
          "name": "is_published",
          "type": "boolean",
          "not_null": true,
          "default": "false"
        },
        {
          "name": "created_at",
          "type": "timestamp with time zone",
          "not_null": true,
          "default": "now()"
        },
        {
          "name": "updated_at",
          "type": "timestamp with time zone",
          "not_null": true,
          "default": "now()"
        }
      ]
    },
    {
      "table": "ingredients",
      "rls": true,
      "force_rls": false,
      "columns": [
        {
          "name": "id",
          "type": "uuid",
          "not_null": true,
          "default": "gen_random_uuid()"
        },
        {
          "name": "restaurant_id",
          "type": "uuid",
          "not_null": true,
          "default": null
        },
        {
          "name": "name_ar",
          "type": "text",
          "not_null": true,
          "default": null
        },
        {
          "name": "name_en",
          "type": "text",
          "not_null": true,
          "default": null
        },
        {
          "name": "allergen_code",
          "type": "text",
          "not_null": false,
          "default": null
        },
        {
          "name": "is_published",
          "type": "boolean",
          "not_null": true,
          "default": "false"
        },
        {
          "name": "created_at",
          "type": "timestamp with time zone",
          "not_null": true,
          "default": "now()"
        },
        {
          "name": "updated_at",
          "type": "timestamp with time zone",
          "not_null": true,
          "default": "now()"
        }
      ]
    },
    {
      "table": "menu_item_ingredients",
      "rls": true,
      "force_rls": false,
      "columns": [
        {
          "name": "id",
          "type": "uuid",
          "not_null": true,
          "default": "gen_random_uuid()"
        },
        {
          "name": "restaurant_id",
          "type": "uuid",
          "not_null": true,
          "default": null
        },
        {
          "name": "menu_item_id",
          "type": "uuid",
          "not_null": true,
          "default": null
        },
        {
          "name": "ingredient_id",
          "type": "uuid",
          "not_null": true,
          "default": null
        },
        {
          "name": "is_removable",
          "type": "boolean",
          "not_null": true,
          "default": "false"
        },
        {
          "name": "is_published",
          "type": "boolean",
          "not_null": true,
          "default": "false"
        },
        {
          "name": "created_at",
          "type": "timestamp with time zone",
          "not_null": true,
          "default": "now()"
        },
        {
          "name": "updated_at",
          "type": "timestamp with time zone",
          "not_null": true,
          "default": "now()"
        }
      ]
    },
    {
      "table": "menu_item_modifier_groups",
      "rls": true,
      "force_rls": false,
      "columns": [
        {
          "name": "id",
          "type": "uuid",
          "not_null": true,
          "default": "gen_random_uuid()"
        },
        {
          "name": "restaurant_id",
          "type": "uuid",
          "not_null": true,
          "default": null
        },
        {
          "name": "menu_item_id",
          "type": "uuid",
          "not_null": true,
          "default": null
        },
        {
          "name": "modifier_group_id",
          "type": "uuid",
          "not_null": true,
          "default": null
        },
        {
          "name": "sort_order",
          "type": "integer",
          "not_null": true,
          "default": "0"
        },
        {
          "name": "is_published",
          "type": "boolean",
          "not_null": true,
          "default": "false"
        },
        {
          "name": "created_at",
          "type": "timestamp with time zone",
          "not_null": true,
          "default": "now()"
        },
        {
          "name": "updated_at",
          "type": "timestamp with time zone",
          "not_null": true,
          "default": "now()"
        }
      ]
    },
    {
      "table": "menu_items",
      "rls": true,
      "force_rls": false,
      "columns": [
        {
          "name": "id",
          "type": "uuid",
          "not_null": true,
          "default": "gen_random_uuid()"
        },
        {
          "name": "restaurant_id",
          "type": "uuid",
          "not_null": true,
          "default": null
        },
        {
          "name": "category_id",
          "type": "uuid",
          "not_null": true,
          "default": null
        },
        {
          "name": "name_ar",
          "type": "text",
          "not_null": true,
          "default": null
        },
        {
          "name": "name_en",
          "type": "text",
          "not_null": true,
          "default": null
        },
        {
          "name": "description_ar",
          "type": "text",
          "not_null": true,
          "default": "''::text"
        },
        {
          "name": "description_en",
          "type": "text",
          "not_null": true,
          "default": "''::text"
        },
        {
          "name": "price",
          "type": "numeric(19,4)",
          "not_null": true,
          "default": null
        },
        {
          "name": "is_available",
          "type": "boolean",
          "not_null": true,
          "default": "true"
        },
        {
          "name": "sort_order",
          "type": "integer",
          "not_null": true,
          "default": "0"
        },
        {
          "name": "is_published",
          "type": "boolean",
          "not_null": true,
          "default": "false"
        },
        {
          "name": "created_at",
          "type": "timestamp with time zone",
          "not_null": true,
          "default": "now()"
        },
        {
          "name": "updated_at",
          "type": "timestamp with time zone",
          "not_null": true,
          "default": "now()"
        }
      ]
    },
    {
      "table": "modifier_groups",
      "rls": true,
      "force_rls": false,
      "columns": [
        {
          "name": "id",
          "type": "uuid",
          "not_null": true,
          "default": "gen_random_uuid()"
        },
        {
          "name": "restaurant_id",
          "type": "uuid",
          "not_null": true,
          "default": null
        },
        {
          "name": "name_ar",
          "type": "text",
          "not_null": true,
          "default": null
        },
        {
          "name": "name_en",
          "type": "text",
          "not_null": true,
          "default": null
        },
        {
          "name": "min_selections",
          "type": "integer",
          "not_null": true,
          "default": "0"
        },
        {
          "name": "max_selections",
          "type": "integer",
          "not_null": true,
          "default": "1"
        },
        {
          "name": "is_published",
          "type": "boolean",
          "not_null": true,
          "default": "false"
        },
        {
          "name": "created_at",
          "type": "timestamp with time zone",
          "not_null": true,
          "default": "now()"
        },
        {
          "name": "updated_at",
          "type": "timestamp with time zone",
          "not_null": true,
          "default": "now()"
        }
      ]
    },
    {
      "table": "modifier_options",
      "rls": true,
      "force_rls": false,
      "columns": [
        {
          "name": "id",
          "type": "uuid",
          "not_null": true,
          "default": "gen_random_uuid()"
        },
        {
          "name": "restaurant_id",
          "type": "uuid",
          "not_null": true,
          "default": null
        },
        {
          "name": "modifier_group_id",
          "type": "uuid",
          "not_null": true,
          "default": null
        },
        {
          "name": "ingredient_id",
          "type": "uuid",
          "not_null": false,
          "default": null
        },
        {
          "name": "name_ar",
          "type": "text",
          "not_null": true,
          "default": null
        },
        {
          "name": "name_en",
          "type": "text",
          "not_null": true,
          "default": null
        },
        {
          "name": "price_delta",
          "type": "numeric(19,4)",
          "not_null": true,
          "default": "0"
        },
        {
          "name": "is_available",
          "type": "boolean",
          "not_null": true,
          "default": "true"
        },
        {
          "name": "is_published",
          "type": "boolean",
          "not_null": true,
          "default": "false"
        },
        {
          "name": "created_at",
          "type": "timestamp with time zone",
          "not_null": true,
          "default": "now()"
        },
        {
          "name": "updated_at",
          "type": "timestamp with time zone",
          "not_null": true,
          "default": "now()"
        }
      ]
    },
    {
      "table": "profiles",
      "rls": true,
      "force_rls": false,
      "columns": [
        {
          "name": "user_id",
          "type": "uuid",
          "not_null": true,
          "default": null
        },
        {
          "name": "display_name",
          "type": "text",
          "not_null": true,
          "default": "''::text"
        },
        {
          "name": "preferred_locale",
          "type": "text",
          "not_null": true,
          "default": "'ar'::text"
        },
        {
          "name": "created_at",
          "type": "timestamp with time zone",
          "not_null": true,
          "default": "now()"
        },
        {
          "name": "updated_at",
          "type": "timestamp with time zone",
          "not_null": true,
          "default": "now()"
        }
      ]
    },
    {
      "table": "restaurant_memberships",
      "rls": true,
      "force_rls": false,
      "columns": [
        {
          "name": "restaurant_id",
          "type": "uuid",
          "not_null": true,
          "default": null
        },
        {
          "name": "user_id",
          "type": "uuid",
          "not_null": true,
          "default": null
        },
        {
          "name": "role",
          "type": "restaurant_role",
          "not_null": true,
          "default": null
        },
        {
          "name": "created_at",
          "type": "timestamp with time zone",
          "not_null": true,
          "default": "now()"
        }
      ]
    },
    {
      "table": "restaurants",
      "rls": true,
      "force_rls": false,
      "columns": [
        {
          "name": "id",
          "type": "uuid",
          "not_null": true,
          "default": "gen_random_uuid()"
        },
        {
          "name": "slug",
          "type": "text",
          "not_null": true,
          "default": null
        },
        {
          "name": "name_ar",
          "type": "text",
          "not_null": true,
          "default": null
        },
        {
          "name": "name_en",
          "type": "text",
          "not_null": true,
          "default": null
        },
        {
          "name": "description_ar",
          "type": "text",
          "not_null": true,
          "default": "''::text"
        },
        {
          "name": "description_en",
          "type": "text",
          "not_null": true,
          "default": "''::text"
        },
        {
          "name": "currency_code",
          "type": "text",
          "not_null": true,
          "default": null
        },
        {
          "name": "is_published",
          "type": "boolean",
          "not_null": true,
          "default": "false"
        },
        {
          "name": "created_at",
          "type": "timestamp with time zone",
          "not_null": true,
          "default": "now()"
        },
        {
          "name": "updated_at",
          "type": "timestamp with time zone",
          "not_null": true,
          "default": "now()"
        }
      ]
    },
    {
      "table": "user_roles",
      "rls": true,
      "force_rls": false,
      "columns": [
        {
          "name": "user_id",
          "type": "uuid",
          "not_null": true,
          "default": null
        },
        {
          "name": "role",
          "type": "app_role",
          "not_null": true,
          "default": null
        }
      ]
    }
  ],
  "constraints": [
    {
      "table": "audit_events",
      "name": "audit_events_action_check",
      "type": "c",
      "definition": "CHECK ((action = ANY (ARRAY['INSERT'::text, 'UPDATE'::text, 'DELETE'::text])))",
      "validated": true
    },
    {
      "table": "audit_events",
      "name": "audit_events_pkey",
      "type": "p",
      "definition": "PRIMARY KEY (id)",
      "validated": true
    },
    {
      "table": "audit_events",
      "name": "audit_events_restaurant_id_fkey",
      "type": "f",
      "definition": "FOREIGN KEY (restaurant_id) REFERENCES restaurants(id) ON DELETE RESTRICT",
      "validated": true
    },
    {
      "table": "branches",
      "name": "branches_pkey",
      "type": "p",
      "definition": "PRIMARY KEY (id)",
      "validated": true
    },
    {
      "table": "branches",
      "name": "branches_restaurant_id_fkey",
      "type": "f",
      "definition": "FOREIGN KEY (restaurant_id) REFERENCES restaurants(id) ON DELETE CASCADE",
      "validated": true
    },
    {
      "table": "branches",
      "name": "branches_restaurant_id_id_key",
      "type": "u",
      "definition": "UNIQUE (restaurant_id, id)",
      "validated": true
    },
    {
      "table": "business_hours",
      "name": "business_hours_check",
      "type": "c",
      "definition": "CHECK ((closes_next_day OR (closes_at > opens_at)))",
      "validated": true
    },
    {
      "table": "business_hours",
      "name": "business_hours_pkey",
      "type": "p",
      "definition": "PRIMARY KEY (id)",
      "validated": true
    },
    {
      "table": "business_hours",
      "name": "business_hours_restaurant_id_branch_id_fkey",
      "type": "f",
      "definition": "FOREIGN KEY (restaurant_id, branch_id) REFERENCES branches(restaurant_id, id) ON DELETE CASCADE",
      "validated": true
    },
    {
      "table": "business_hours",
      "name": "business_hours_restaurant_id_branch_id_weekday_opens_at_key",
      "type": "u",
      "definition": "UNIQUE (restaurant_id, branch_id, weekday, opens_at)",
      "validated": true
    },
    {
      "table": "business_hours",
      "name": "business_hours_restaurant_id_fkey",
      "type": "f",
      "definition": "FOREIGN KEY (restaurant_id) REFERENCES restaurants(id) ON DELETE CASCADE",
      "validated": true
    },
    {
      "table": "business_hours",
      "name": "business_hours_restaurant_id_id_key",
      "type": "u",
      "definition": "UNIQUE (restaurant_id, id)",
      "validated": true
    },
    {
      "table": "business_hours",
      "name": "business_hours_weekday_check",
      "type": "c",
      "definition": "CHECK (((weekday >= 0) AND (weekday <= 6)))",
      "validated": true
    },
    {
      "table": "categories",
      "name": "categories_pkey",
      "type": "p",
      "definition": "PRIMARY KEY (id)",
      "validated": true
    },
    {
      "table": "categories",
      "name": "categories_restaurant_id_fkey",
      "type": "f",
      "definition": "FOREIGN KEY (restaurant_id) REFERENCES restaurants(id) ON DELETE CASCADE",
      "validated": true
    },
    {
      "table": "categories",
      "name": "categories_restaurant_id_id_key",
      "type": "u",
      "definition": "UNIQUE (restaurant_id, id)",
      "validated": true
    },
    {
      "table": "currencies",
      "name": "currencies_code_check",
      "type": "c",
      "definition": "CHECK ((code ~ '^[A-Z]{3}$f16_snapshot$::jsonb;
  v_actual jsonb;
BEGIN
  SELECT jsonb_build_object(
    'tables',coalesce((
      SELECT jsonb_agg(jsonb_build_object(
        'table',c.relname,
        'rls',c.relrowsecurity,
        'force_rls',c.relforcerowsecurity,
        'columns',(
          SELECT coalesce(jsonb_agg(jsonb_build_object(
            'name',a.attname,
            'type',format_type(a.atttypid,a.atttypmod),
            'not_null',a.attnotnull,
            'default',pg_get_expr(d.adbin,d.adrelid)
          ) ORDER BY a.attnum),'[]'::jsonb)
          FROM pg_attribute a
          LEFT JOIN pg_attrdef d ON d.adrelid=a.attrelid AND d.adnum=a.attnum
          WHERE a.attrelid=c.oid AND a.attnum>0 AND NOT a.attisdropped
        )
      ) ORDER BY c.relname)
      FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
      WHERE n.nspname='public' AND c.relkind IN ('r','p')
    ),'[]'::jsonb),
    'constraints',coalesce((
      SELECT jsonb_agg(jsonb_build_object(
        'table',c.relname,'name',con.conname,'type',con.contype,
        'definition',pg_get_constraintdef(con.oid),'validated',con.convalidated
      ) ORDER BY c.relname,con.conname)
      FROM pg_constraint con JOIN pg_class c ON c.oid=con.conrelid
      JOIN pg_namespace n ON n.oid=c.relnamespace
      WHERE n.nspname='public'
    ),'[]'::jsonb),
    'policies',coalesce((
      SELECT jsonb_agg(jsonb_build_object(
        'table',tablename,'name',policyname,'permissive',permissive,
        'roles',to_jsonb(ARRAY(SELECT unnest(roles) ORDER BY 1)),
        'command',cmd,'using',qual,'check',with_check
      ) ORDER BY tablename,policyname)
      FROM pg_policies
      WHERE schemaname='public'
    ),'[]'::jsonb),
    'triggers',coalesce((
      SELECT jsonb_agg(jsonb_build_object(
        'table',c.relname,'name',t.tgname,
        'definition',pg_get_triggerdef(t.oid),'enabled',t.tgenabled
      ) ORDER BY c.relname,t.tgname)
      FROM pg_trigger t JOIN pg_class c ON c.oid=t.tgrelid
      JOIN pg_namespace n ON n.oid=c.relnamespace
      WHERE NOT t.tgisinternal AND n.nspname='public'
    ),'[]'::jsonb),
    'indexes',coalesce((
      SELECT jsonb_agg(jsonb_build_object(
        'table',tablename,'name',indexname,'definition',indexdef
      ) ORDER BY tablename,indexname)
      FROM pg_indexes
      WHERE schemaname='public'
    ),'[]'::jsonb),
    'types',coalesce((
      SELECT jsonb_agg(jsonb_build_object(
        'schema',n.nspname,'name',t.typname,'owner',pg_get_userbyid(t.typowner),
        'kind',t.typtype,
        'base_type',CASE WHEN t.typbasetype=0 THEN NULL ELSE format_type(t.typbasetype,t.typtypmod) END,
        'not_null',t.typnotnull,
        'enum_labels',(SELECT jsonb_agg(e.enumlabel ORDER BY e.enumsortorder) FROM pg_enum e WHERE e.enumtypid=t.oid)
      ) ORDER BY n.nspname,t.typname)
      FROM pg_type t JOIN pg_namespace n ON n.oid=t.typnamespace
      WHERE n.nspname IN ('public','dawqly_private') AND t.typtype IN ('e','d')
    ),'[]'::jsonb),
    'sequences',coalesce((
      SELECT jsonb_agg(jsonb_build_object(
        'schema',n.nspname,'name',c.relname,'owner',pg_get_userbyid(c.relowner),
        'data_type',format_type(s.seqtypid,NULL),'start',s.seqstart::text,
        'increment',s.seqincrement::text,'min',s.seqmin::text,'max',s.seqmax::text,
        'cache',s.seqcache::text,'cycle',s.seqcycle,
        'attached_table',d.refobjid::regclass::text,
        'attached_column',a.attname,'dependency_type',d.deptype
      ) ORDER BY n.nspname,c.relname)
      FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
      JOIN pg_sequence s ON s.seqrelid=c.oid
      LEFT JOIN pg_depend d ON d.objid=c.oid
        AND d.classid='pg_class'::regclass
        AND d.refclassid='pg_class'::regclass
        AND d.deptype IN ('a','i')
      LEFT JOIN pg_attribute a ON a.attrelid=d.refobjid AND a.attnum=d.refobjsubid
      WHERE n.nspname IN ('public','dawqly_private') AND c.relkind='S'
    ),'[]'::jsonb),
    'schemas',coalesce((
      SELECT jsonb_agg(jsonb_build_object(
        'name',n.nspname,'owner',pg_get_userbyid(n.nspowner)
      ) ORDER BY n.nspname)
      FROM pg_namespace n WHERE n.nspname IN ('public','dawqly_private')
    ),'[]'::jsonb),
    'functions',coalesce((
      SELECT jsonb_agg(jsonb_build_object(
        'signature',p.oid::regprocedure::text,
        'owner',pg_get_userbyid(p.proowner),
        'language',l.lanname,
        'security_definer',p.prosecdef,
        'settings',p.proconfig,
        'source_normalized',regexp_replace(regexp_replace(p.prosrc, '--[^' || chr(10) || ']*', '', 'g'), '[[:space:]]+', '', 'g')
      ) ORDER BY n.nspname,p.proname,pg_get_function_identity_arguments(p.oid))
      FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
      JOIN pg_language l ON l.oid=p.prolang
      WHERE n.nspname IN ('public','dawqly_private')
    ),'[]'::jsonb)
  ) INTO v_actual;

  IF v_actual IS DISTINCT FROM v_expected THEN
    RAISE EXCEPTION 'F16 production foundation catalog comparison failed'
      USING DETAIL = 'Top-level equality: tables=' || ((v_expected->'tables') = (v_actual->'tables'))::text
        || ', constraints=' || ((v_expected->'constraints') = (v_actual->'constraints'))::text
        || ', policies=' || ((v_expected->'policies') = (v_actual->'policies'))::text
        || ', triggers=' || ((v_expected->'triggers') = (v_actual->'triggers'))::text
        || ', indexes=' || ((v_expected->'indexes') = (v_actual->'indexes'))::text
        || ', functions=' || ((v_expected->'functions') = (v_actual->'functions'))::text
        || '. Expected sizes: '
        || jsonb_build_object(
          'tables',jsonb_array_length(v_expected->'tables'),
          'constraints',jsonb_array_length(v_expected->'constraints'),
          'policies',jsonb_array_length(v_expected->'policies'),
          'triggers',jsonb_array_length(v_expected->'triggers'),
          'indexes',jsonb_array_length(v_expected->'indexes'),
          'functions',jsonb_array_length(v_expected->'functions')
        )::text
        || '; actual sizes: '
        || jsonb_build_object(
          'tables',jsonb_array_length(v_actual->'tables'),
          'constraints',jsonb_array_length(v_actual->'constraints'),
          'policies',jsonb_array_length(v_actual->'policies'),
          'triggers',jsonb_array_length(v_actual->'triggers'),
          'indexes',jsonb_array_length(v_actual->'indexes'),
          'functions',jsonb_array_length(v_actual->'functions')
        )::text;
  END IF;
END
$verify$;

SELECT 'F16 Production foundation catalog snapshot matched exactly' AS result;
::text))",
      "validated": true
    },
    {
      "table": "currencies",
      "name": "currencies_minor_units_check",
      "type": "c",
      "definition": "CHECK (((minor_units >= 0) AND (minor_units <= 4)))",
      "validated": true
    },
    {
      "table": "currencies",
      "name": "currencies_pkey",
      "type": "p",
      "definition": "PRIMARY KEY (code)",
      "validated": true
    },
    {
      "table": "delivery_zones",
      "name": "delivery_zones_delivery_fee_check",
      "type": "c",
      "definition": "CHECK (((delivery_fee >= (0)::numeric) AND (delivery_fee <> 'NaN'::numeric)))",
      "validated": true
    },
    {
      "table": "delivery_zones",
      "name": "delivery_zones_minimum_order_check",
      "type": "c",
      "definition": "CHECK (((minimum_order >= (0)::numeric) AND (minimum_order <> 'NaN'::numeric)))",
      "validated": true
    },
    {
      "table": "delivery_zones",
      "name": "delivery_zones_pkey",
      "type": "p",
      "definition": "PRIMARY KEY (id)",
      "validated": true
    },
    {
      "table": "delivery_zones",
      "name": "delivery_zones_restaurant_id_branch_id_fkey",
      "type": "f",
      "definition": "FOREIGN KEY (restaurant_id, branch_id) REFERENCES branches(restaurant_id, id) ON DELETE CASCADE",
      "validated": true
    },
    {
      "table": "delivery_zones",
      "name": "delivery_zones_restaurant_id_fkey",
      "type": "f",
      "definition": "FOREIGN KEY (restaurant_id) REFERENCES restaurants(id) ON DELETE CASCADE",
      "validated": true
    },
    {
      "table": "delivery_zones",
      "name": "delivery_zones_restaurant_id_id_key",
      "type": "u",
      "definition": "UNIQUE (restaurant_id, id)",
      "validated": true
    },
    {
      "table": "ingredients",
      "name": "ingredients_allergen_code_check",
      "type": "c",
      "definition": "CHECK (((allergen_code IS NULL) OR (length(allergen_code) <= 80)))",
      "validated": true
    },
    {
      "table": "ingredients",
      "name": "ingredients_pkey",
      "type": "p",
      "definition": "PRIMARY KEY (id)",
      "validated": true
    },
    {
      "table": "ingredients",
      "name": "ingredients_restaurant_id_fkey",
      "type": "f",
      "definition": "FOREIGN KEY (restaurant_id) REFERENCES restaurants(id) ON DELETE CASCADE",
      "validated": true
    },
    {
      "table": "ingredients",
      "name": "ingredients_restaurant_id_id_key",
      "type": "u",
      "definition": "UNIQUE (restaurant_id, id)",
      "validated": true
    },
    {
      "table": "menu_item_ingredients",
      "name": "menu_item_ingredients_pkey",
      "type": "p",
      "definition": "PRIMARY KEY (id)",
      "validated": true
    },
    {
      "table": "menu_item_ingredients",
      "name": "menu_item_ingredients_restaurant_id_fkey",
      "type": "f",
      "definition": "FOREIGN KEY (restaurant_id) REFERENCES restaurants(id) ON DELETE CASCADE",
      "validated": true
    },
    {
      "table": "menu_item_ingredients",
      "name": "menu_item_ingredients_restaurant_id_id_key",
      "type": "u",
      "definition": "UNIQUE (restaurant_id, id)",
      "validated": true
    },
    {
      "table": "menu_item_ingredients",
      "name": "menu_item_ingredients_restaurant_id_ingredient_id_fkey",
      "type": "f",
      "definition": "FOREIGN KEY (restaurant_id, ingredient_id) REFERENCES ingredients(restaurant_id, id) ON DELETE RESTRICT",
      "validated": true
    },
    {
      "table": "menu_item_ingredients",
      "name": "menu_item_ingredients_restaurant_id_menu_item_id_fkey",
      "type": "f",
      "definition": "FOREIGN KEY (restaurant_id, menu_item_id) REFERENCES menu_items(restaurant_id, id) ON DELETE CASCADE",
      "validated": true
    },
    {
      "table": "menu_item_ingredients",
      "name": "menu_item_ingredients_restaurant_id_menu_item_id_ingredient_key",
      "type": "u",
      "definition": "UNIQUE (restaurant_id, menu_item_id, ingredient_id)",
      "validated": true
    },
    {
      "table": "menu_item_modifier_groups",
      "name": "menu_item_modifier_groups_pkey",
      "type": "p",
      "definition": "PRIMARY KEY (id)",
      "validated": true
    },
    {
      "table": "menu_item_modifier_groups",
      "name": "menu_item_modifier_groups_restaurant_id_fkey",
      "type": "f",
      "definition": "FOREIGN KEY (restaurant_id) REFERENCES restaurants(id) ON DELETE CASCADE",
      "validated": true
    },
    {
      "table": "menu_item_modifier_groups",
      "name": "menu_item_modifier_groups_restaurant_id_id_key",
      "type": "u",
      "definition": "UNIQUE (restaurant_id, id)",
      "validated": true
    },
    {
      "table": "menu_item_modifier_groups",
      "name": "menu_item_modifier_groups_restaurant_id_menu_item_id_fkey",
      "type": "f",
      "definition": "FOREIGN KEY (restaurant_id, menu_item_id) REFERENCES menu_items(restaurant_id, id) ON DELETE CASCADE",
      "validated": true
    },
    {
      "table": "menu_item_modifier_groups",
      "name": "menu_item_modifier_groups_restaurant_id_menu_item_id_modifi_key",
      "type": "u",
      "definition": "UNIQUE (restaurant_id, menu_item_id, modifier_group_id)",
      "validated": true
    },
    {
      "table": "menu_item_modifier_groups",
      "name": "menu_item_modifier_groups_restaurant_id_modifier_group_id_fkey",
      "type": "f",
      "definition": "FOREIGN KEY (restaurant_id, modifier_group_id) REFERENCES modifier_groups(restaurant_id, id) ON DELETE CASCADE",
      "validated": true
    },
    {
      "table": "menu_items",
      "name": "menu_items_pkey",
      "type": "p",
      "definition": "PRIMARY KEY (id)",
      "validated": true
    },
    {
      "table": "menu_items",
      "name": "menu_items_price_check",
      "type": "c",
      "definition": "CHECK (((price >= (0)::numeric) AND (price <> 'NaN'::numeric)))",
      "validated": true
    },
    {
      "table": "menu_items",
      "name": "menu_items_restaurant_id_category_id_fkey",
      "type": "f",
      "definition": "FOREIGN KEY (restaurant_id, category_id) REFERENCES categories(restaurant_id, id) ON DELETE RESTRICT",
      "validated": true
    },
    {
      "table": "menu_items",
      "name": "menu_items_restaurant_id_fkey",
      "type": "f",
      "definition": "FOREIGN KEY (restaurant_id) REFERENCES restaurants(id) ON DELETE CASCADE",
      "validated": true
    },
    {
      "table": "menu_items",
      "name": "menu_items_restaurant_id_id_key",
      "type": "u",
      "definition": "UNIQUE (restaurant_id, id)",
      "validated": true
    },
    {
      "table": "modifier_groups",
      "name": "modifier_groups_check",
      "type": "c",
      "definition": "CHECK ((max_selections >= min_selections))",
      "validated": true
    },
    {
      "table": "modifier_groups",
      "name": "modifier_groups_min_selections_check",
      "type": "c",
      "definition": "CHECK ((min_selections >= 0))",
      "validated": true
    },
    {
      "table": "modifier_groups",
      "name": "modifier_groups_pkey",
      "type": "p",
      "definition": "PRIMARY KEY (id)",
      "validated": true
    },
    {
      "table": "modifier_groups",
      "name": "modifier_groups_restaurant_id_fkey",
      "type": "f",
      "definition": "FOREIGN KEY (restaurant_id) REFERENCES restaurants(id) ON DELETE CASCADE",
      "validated": true
    },
    {
      "table": "modifier_groups",
      "name": "modifier_groups_restaurant_id_id_key",
      "type": "u",
      "definition": "UNIQUE (restaurant_id, id)",
      "validated": true
    },
    {
      "table": "modifier_options",
      "name": "modifier_options_pkey",
      "type": "p",
      "definition": "PRIMARY KEY (id)",
      "validated": true
    },
    {
      "table": "modifier_options",
      "name": "modifier_options_price_delta_check",
      "type": "c",
      "definition": "CHECK (((price_delta >= (0)::numeric) AND (price_delta <> 'NaN'::numeric)))",
      "validated": true
    },
    {
      "table": "modifier_options",
      "name": "modifier_options_restaurant_id_fkey",
      "type": "f",
      "definition": "FOREIGN KEY (restaurant_id) REFERENCES restaurants(id) ON DELETE CASCADE",
      "validated": true
    },
    {
      "table": "modifier_options",
      "name": "modifier_options_restaurant_id_id_key",
      "type": "u",
      "definition": "UNIQUE (restaurant_id, id)",
      "validated": true
    },
    {
      "table": "modifier_options",
      "name": "modifier_options_restaurant_id_ingredient_id_fkey",
      "type": "f",
      "definition": "FOREIGN KEY (restaurant_id, ingredient_id) REFERENCES ingredients(restaurant_id, id) ON DELETE RESTRICT",
      "validated": true
    },
    {
      "table": "modifier_options",
      "name": "modifier_options_restaurant_id_modifier_group_id_fkey",
      "type": "f",
      "definition": "FOREIGN KEY (restaurant_id, modifier_group_id) REFERENCES modifier_groups(restaurant_id, id) ON DELETE CASCADE",
      "validated": true
    },
    {
      "table": "profiles",
      "name": "profiles_display_name_check",
      "type": "c",
      "definition": "CHECK ((length(display_name) <= 160))",
      "validated": true
    },
    {
      "table": "profiles",
      "name": "profiles_pkey",
      "type": "p",
      "definition": "PRIMARY KEY (user_id)",
      "validated": true
    },
    {
      "table": "profiles",
      "name": "profiles_preferred_locale_check",
      "type": "c",
      "definition": "CHECK ((preferred_locale = ANY (ARRAY['ar'::text, 'en'::text])))",
      "validated": true
    },
    {
      "table": "profiles",
      "name": "profiles_user_id_fkey",
      "type": "f",
      "definition": "FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE",
      "validated": true
    },
    {
      "table": "restaurant_memberships",
      "name": "restaurant_memberships_pkey",
      "type": "p",
      "definition": "PRIMARY KEY (restaurant_id, user_id)",
      "validated": true
    },
    {
      "table": "restaurant_memberships",
      "name": "restaurant_memberships_restaurant_id_fkey",
      "type": "f",
      "definition": "FOREIGN KEY (restaurant_id) REFERENCES restaurants(id) ON DELETE CASCADE",
      "validated": true
    },
    {
      "table": "restaurant_memberships",
      "name": "restaurant_memberships_user_id_fkey",
      "type": "f",
      "definition": "FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE RESTRICT",
      "validated": true
    },
    {
      "table": "restaurants",
      "name": "restaurants_currency_code_fkey",
      "type": "f",
      "definition": "FOREIGN KEY (currency_code) REFERENCES currencies(code)",
      "validated": true
    },
    {
      "table": "restaurants",
      "name": "restaurants_name_ar_check",
      "type": "c",
      "definition": "CHECK (((length(btrim(name_ar)) >= 1) AND (length(btrim(name_ar)) <= 160)))",
      "validated": true
    },
    {
      "table": "restaurants",
      "name": "restaurants_name_en_check",
      "type": "c",
      "definition": "CHECK (((length(btrim(name_en)) >= 1) AND (length(btrim(name_en)) <= 160)))",
      "validated": true
    },
    {
      "table": "restaurants",
      "name": "restaurants_pkey",
      "type": "p",
      "definition": "PRIMARY KEY (id)",
      "validated": true
    },
    {
      "table": "restaurants",
      "name": "restaurants_slug_check",
      "type": "c",
      "definition": "CHECK ((slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$f16_snapshot$::jsonb;
  v_actual jsonb;
BEGIN
  SELECT jsonb_build_object(
    'tables',coalesce((
      SELECT jsonb_agg(jsonb_build_object(
        'table',c.relname,
        'rls',c.relrowsecurity,
        'force_rls',c.relforcerowsecurity,
        'columns',(
          SELECT coalesce(jsonb_agg(jsonb_build_object(
            'name',a.attname,
            'type',format_type(a.atttypid,a.atttypmod),
            'not_null',a.attnotnull,
            'default',pg_get_expr(d.adbin,d.adrelid)
          ) ORDER BY a.attnum),'[]'::jsonb)
          FROM pg_attribute a
          LEFT JOIN pg_attrdef d ON d.adrelid=a.attrelid AND d.adnum=a.attnum
          WHERE a.attrelid=c.oid AND a.attnum>0 AND NOT a.attisdropped
        )
      ) ORDER BY c.relname)
      FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
      WHERE n.nspname='public' AND c.relkind IN ('r','p')
    ),'[]'::jsonb),
    'constraints',coalesce((
      SELECT jsonb_agg(jsonb_build_object(
        'table',c.relname,'name',con.conname,'type',con.contype,
        'definition',pg_get_constraintdef(con.oid),'validated',con.convalidated
      ) ORDER BY c.relname,con.conname)
      FROM pg_constraint con JOIN pg_class c ON c.oid=con.conrelid
      JOIN pg_namespace n ON n.oid=c.relnamespace
      WHERE n.nspname='public'
    ),'[]'::jsonb),
    'policies',coalesce((
      SELECT jsonb_agg(jsonb_build_object(
        'table',tablename,'name',policyname,'permissive',permissive,
        'roles',to_jsonb(ARRAY(SELECT unnest(roles) ORDER BY 1)),
        'command',cmd,'using',qual,'check',with_check
      ) ORDER BY tablename,policyname)
      FROM pg_policies
      WHERE schemaname='public'
    ),'[]'::jsonb),
    'triggers',coalesce((
      SELECT jsonb_agg(jsonb_build_object(
        'table',c.relname,'name',t.tgname,
        'definition',pg_get_triggerdef(t.oid),'enabled',t.tgenabled
      ) ORDER BY c.relname,t.tgname)
      FROM pg_trigger t JOIN pg_class c ON c.oid=t.tgrelid
      JOIN pg_namespace n ON n.oid=c.relnamespace
      WHERE NOT t.tgisinternal AND n.nspname='public'
    ),'[]'::jsonb),
    'indexes',coalesce((
      SELECT jsonb_agg(jsonb_build_object(
        'table',tablename,'name',indexname,'definition',indexdef
      ) ORDER BY tablename,indexname)
      FROM pg_indexes
      WHERE schemaname='public'
    ),'[]'::jsonb),
    'functions',coalesce((
      SELECT jsonb_agg(jsonb_build_object(
        'signature',p.oid::regprocedure::text,
        'owner',pg_get_userbyid(p.proowner),
        'language',l.lanname,
        'security_definer',p.prosecdef,
        'settings',p.proconfig,
        'source_normalized',regexp_replace(regexp_replace(p.prosrc, '--[^' || chr(10) || ']*', '', 'g'), '[[:space:]]+', '', 'g')
      ) ORDER BY n.nspname,p.proname,pg_get_function_identity_arguments(p.oid))
      FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
      JOIN pg_language l ON l.oid=p.prolang
      WHERE n.nspname IN ('public','dawqly_private')
    ),'[]'::jsonb)
  ) INTO v_actual;

  IF v_actual IS DISTINCT FROM v_expected THEN
    RAISE EXCEPTION 'F16 production foundation catalog comparison failed'
      USING DETAIL = 'Top-level equality: tables=' || ((v_expected->'tables') = (v_actual->'tables'))::text
        || ', constraints=' || ((v_expected->'constraints') = (v_actual->'constraints'))::text
        || ', policies=' || ((v_expected->'policies') = (v_actual->'policies'))::text
        || ', triggers=' || ((v_expected->'triggers') = (v_actual->'triggers'))::text
        || ', indexes=' || ((v_expected->'indexes') = (v_actual->'indexes'))::text
        || ', functions=' || ((v_expected->'functions') = (v_actual->'functions'))::text
        || '. Expected sizes: '
        || jsonb_build_object(
          'tables',jsonb_array_length(v_expected->'tables'),
          'constraints',jsonb_array_length(v_expected->'constraints'),
          'policies',jsonb_array_length(v_expected->'policies'),
          'triggers',jsonb_array_length(v_expected->'triggers'),
          'indexes',jsonb_array_length(v_expected->'indexes'),
          'functions',jsonb_array_length(v_expected->'functions')
        )::text
        || '; actual sizes: '
        || jsonb_build_object(
          'tables',jsonb_array_length(v_actual->'tables'),
          'constraints',jsonb_array_length(v_actual->'constraints'),
          'policies',jsonb_array_length(v_actual->'policies'),
          'triggers',jsonb_array_length(v_actual->'triggers'),
          'indexes',jsonb_array_length(v_actual->'indexes'),
          'functions',jsonb_array_length(v_actual->'functions')
        )::text;
  END IF;
END
$verify$;

SELECT 'F16 Production foundation catalog snapshot matched exactly' AS result;
::text))",
      "validated": true
    },
    {
      "table": "restaurants",
      "name": "restaurants_slug_key",
      "type": "u",
      "definition": "UNIQUE (slug)",
      "validated": true
    },
    {
      "table": "user_roles",
      "name": "user_roles_pkey",
      "type": "p",
      "definition": "PRIMARY KEY (user_id, role)",
      "validated": true
    },
    {
      "table": "user_roles",
      "name": "user_roles_user_id_fkey",
      "type": "f",
      "definition": "FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE",
      "validated": true
    }
  ],
  "policies": [
    {
      "table": "audit_events",
      "name": "audit_operator_read",
      "permissive": "PERMISSIVE",
      "roles": [
        "authenticated"
      ],
      "command": "SELECT",
      "using": "(dawqly_private.has_restaurant_role(restaurant_id, ARRAY['owner'::restaurant_role, 'manager'::restaurant_role]) OR ( SELECT dawqly_private.is_platform_admin() AS is_platform_admin))",
      "check": null
    },
    {
      "table": "branches",
      "name": "branches_delete",
      "permissive": "PERMISSIVE",
      "roles": [
        "authenticated"
      ],
      "command": "DELETE",
      "using": "dawqly_private.has_restaurant_role(restaurant_id, ARRAY['owner'::restaurant_role, 'manager'::restaurant_role])",
      "check": null
    },
    {
      "table": "branches",
      "name": "branches_insert",
      "permissive": "PERMISSIVE",
      "roles": [
        "authenticated"
      ],
      "command": "INSERT",
      "using": null,
      "check": "dawqly_private.has_restaurant_role(restaurant_id, ARRAY['owner'::restaurant_role, 'manager'::restaurant_role])"
    },
    {
      "table": "branches",
      "name": "branches_public_read",
      "permissive": "PERMISSIVE",
      "roles": [
        "anon"
      ],
      "command": "SELECT",
      "using": "(is_published AND dawqly_private.restaurant_is_published(restaurant_id))",
      "check": null
    },
    {
      "table": "branches",
      "name": "branches_staff_read",
      "permissive": "PERMISSIVE",
      "roles": [
        "authenticated"
      ],
      "command": "SELECT",
      "using": "((is_published AND dawqly_private.restaurant_is_published(restaurant_id)) OR dawqly_private.has_restaurant_role(restaurant_id, ARRAY['owner'::restaurant_role, 'manager'::restaurant_role, 'editor'::restaurant_role]))",
      "check": null
    },
    {
      "table": "branches",
      "name": "branches_update",
      "permissive": "PERMISSIVE",
      "roles": [
        "authenticated"
      ],
      "command": "UPDATE",
      "using": "dawqly_private.has_restaurant_role(restaurant_id, ARRAY['owner'::restaurant_role, 'manager'::restaurant_role])",
      "check": "dawqly_private.has_restaurant_role(restaurant_id, ARRAY['owner'::restaurant_role, 'manager'::restaurant_role])"
    },
    {
      "table": "business_hours",
      "name": "business_hours_delete",
      "permissive": "PERMISSIVE",
      "roles": [
        "authenticated"
      ],
      "command": "DELETE",
      "using": "dawqly_private.has_restaurant_role(restaurant_id, ARRAY['owner'::restaurant_role, 'manager'::restaurant_role])",
      "check": null
    },
    {
      "table": "business_hours",
      "name": "business_hours_insert",
      "permissive": "PERMISSIVE",
      "roles": [
        "authenticated"
      ],
      "command": "INSERT",
      "using": null,
      "check": "dawqly_private.has_restaurant_role(restaurant_id, ARRAY['owner'::restaurant_role, 'manager'::restaurant_role])"
    },
    {
      "table": "business_hours",
      "name": "business_hours_public_read",
      "permissive": "PERMISSIVE",
      "roles": [
        "anon"
      ],
      "command": "SELECT",
      "using": "(is_published AND dawqly_private.restaurant_is_published(restaurant_id) AND (EXISTS ( SELECT 1\n   FROM branches p\n  WHERE ((p.restaurant_id = business_hours.restaurant_id) AND (p.id = business_hours.branch_id) AND p.is_published))))",
      "check": null
    },
    {
      "table": "business_hours",
      "name": "business_hours_staff_read",
      "permissive": "PERMISSIVE",
      "roles": [
        "authenticated"
      ],
      "command": "SELECT",
      "using": "((is_published AND dawqly_private.restaurant_is_published(restaurant_id) AND (EXISTS ( SELECT 1\n   FROM branches p\n  WHERE ((p.restaurant_id = business_hours.restaurant_id) AND (p.id = business_hours.branch_id) AND p.is_published)))) OR dawqly_private.has_restaurant_role(restaurant_id, ARRAY['owner'::restaurant_role, 'manager'::restaurant_role, 'editor'::restaurant_role]))",
      "check": null
    },
    {
      "table": "business_hours",
      "name": "business_hours_update",
      "permissive": "PERMISSIVE",
      "roles": [
        "authenticated"
      ],
      "command": "UPDATE",
      "using": "dawqly_private.has_restaurant_role(restaurant_id, ARRAY['owner'::restaurant_role, 'manager'::restaurant_role])",
      "check": "dawqly_private.has_restaurant_role(restaurant_id, ARRAY['owner'::restaurant_role, 'manager'::restaurant_role])"
    },
    {
      "table": "categories",
      "name": "categories_delete",
      "permissive": "PERMISSIVE",
      "roles": [
        "authenticated"
      ],
      "command": "DELETE",
      "using": "dawqly_private.has_restaurant_role(restaurant_id, ARRAY['owner'::restaurant_role, 'manager'::restaurant_role, 'editor'::restaurant_role])",
      "check": null
    },
    {
      "table": "categories",
      "name": "categories_insert",
      "permissive": "PERMISSIVE",
      "roles": [
        "authenticated"
      ],
      "command": "INSERT",
      "using": null,
      "check": "dawqly_private.has_restaurant_role(restaurant_id, ARRAY['owner'::restaurant_role, 'manager'::restaurant_role, 'editor'::restaurant_role])"
    },
    {
      "table": "categories",
      "name": "categories_public_read",
      "permissive": "PERMISSIVE",
      "roles": [
        "anon"
      ],
      "command": "SELECT",
      "using": "(is_published AND dawqly_private.restaurant_is_published(restaurant_id))",
      "check": null
    },
    {
      "table": "categories",
      "name": "categories_staff_read",
      "permissive": "PERMISSIVE",
      "roles": [
        "authenticated"
      ],
      "command": "SELECT",
      "using": "((is_published AND dawqly_private.restaurant_is_published(restaurant_id)) OR dawqly_private.has_restaurant_role(restaurant_id, ARRAY['owner'::restaurant_role, 'manager'::restaurant_role, 'editor'::restaurant_role]))",
      "check": null
    },
    {
      "table": "categories",
      "name": "categories_update",
      "permissive": "PERMISSIVE",
      "roles": [
        "authenticated"
      ],
      "command": "UPDATE",
      "using": "dawqly_private.has_restaurant_role(restaurant_id, ARRAY['owner'::restaurant_role, 'manager'::restaurant_role, 'editor'::restaurant_role])",
      "check": "dawqly_private.has_restaurant_role(restaurant_id, ARRAY['owner'::restaurant_role, 'manager'::restaurant_role, 'editor'::restaurant_role])"
    },
    {
      "table": "currencies",
      "name": "currency_read",
      "permissive": "PERMISSIVE",
      "roles": [
        "anon",
        "authenticated"
      ],
      "command": "SELECT",
      "using": "true",
      "check": null
    },
    {
      "table": "delivery_zones",
      "name": "delivery_zones_delete",
      "permissive": "PERMISSIVE",
      "roles": [
        "authenticated"
      ],
      "command": "DELETE",
      "using": "dawqly_private.has_restaurant_role(restaurant_id, ARRAY['owner'::restaurant_role, 'manager'::restaurant_role])",
      "check": null
    },
    {
      "table": "delivery_zones",
      "name": "delivery_zones_insert",
      "permissive": "PERMISSIVE",
      "roles": [
        "authenticated"
      ],
      "command": "INSERT",
      "using": null,
      "check": "dawqly_private.has_restaurant_role(restaurant_id, ARRAY['owner'::restaurant_role, 'manager'::restaurant_role])"
    },
    {
      "table": "delivery_zones",
      "name": "delivery_zones_public_read",
      "permissive": "PERMISSIVE",
      "roles": [
        "anon"
      ],
      "command": "SELECT",
      "using": "(is_published AND dawqly_private.restaurant_is_published(restaurant_id) AND (EXISTS ( SELECT 1\n   FROM branches p\n  WHERE ((p.restaurant_id = delivery_zones.restaurant_id) AND (p.id = delivery_zones.branch_id) AND p.is_published))))",
      "check": null
    },
    {
      "table": "delivery_zones",
      "name": "delivery_zones_staff_read",
      "permissive": "PERMISSIVE",
      "roles": [
        "authenticated"
      ],
      "command": "SELECT",
      "using": "((is_published AND dawqly_private.restaurant_is_published(restaurant_id) AND (EXISTS ( SELECT 1\n   FROM branches p\n  WHERE ((p.restaurant_id = delivery_zones.restaurant_id) AND (p.id = delivery_zones.branch_id) AND p.is_published)))) OR dawqly_private.has_restaurant_role(restaurant_id, ARRAY['owner'::restaurant_role, 'manager'::restaurant_role, 'editor'::restaurant_role]))",
      "check": null
    },
    {
      "table": "delivery_zones",
      "name": "delivery_zones_update",
      "permissive": "PERMISSIVE",
      "roles": [
        "authenticated"
      ],
      "command": "UPDATE",
      "using": "dawqly_private.has_restaurant_role(restaurant_id, ARRAY['owner'::restaurant_role, 'manager'::restaurant_role])",
      "check": "dawqly_private.has_restaurant_role(restaurant_id, ARRAY['owner'::restaurant_role, 'manager'::restaurant_role])"
    },
    {
      "table": "ingredients",
      "name": "ingredients_delete",
      "permissive": "PERMISSIVE",
      "roles": [
        "authenticated"
      ],
      "command": "DELETE",
      "using": "dawqly_private.has_restaurant_role(restaurant_id, ARRAY['owner'::restaurant_role, 'manager'::restaurant_role, 'editor'::restaurant_role])",
      "check": null
    },
    {
      "table": "ingredients",
      "name": "ingredients_insert",
      "permissive": "PERMISSIVE",
      "roles": [
        "authenticated"
      ],
      "command": "INSERT",
      "using": null,
      "check": "dawqly_private.has_restaurant_role(restaurant_id, ARRAY['owner'::restaurant_role, 'manager'::restaurant_role, 'editor'::restaurant_role])"
    },
    {
      "table": "ingredients",
      "name": "ingredients_public_read",
      "permissive": "PERMISSIVE",
      "roles": [
        "anon"
      ],
      "command": "SELECT",
      "using": "(is_published AND dawqly_private.restaurant_is_published(restaurant_id))",
      "check": null
    },
    {
      "table": "ingredients",
      "name": "ingredients_staff_read",
      "permissive": "PERMISSIVE",
      "roles": [
        "authenticated"
      ],
      "command": "SELECT",
      "using": "((is_published AND dawqly_private.restaurant_is_published(restaurant_id)) OR dawqly_private.has_restaurant_role(restaurant_id, ARRAY['owner'::restaurant_role, 'manager'::restaurant_role, 'editor'::restaurant_role]))",
      "check": null
    },
    {
      "table": "ingredients",
      "name": "ingredients_update",
      "permissive": "PERMISSIVE",
      "roles": [
        "authenticated"
      ],
      "command": "UPDATE",
      "using": "dawqly_private.has_restaurant_role(restaurant_id, ARRAY['owner'::restaurant_role, 'manager'::restaurant_role, 'editor'::restaurant_role])",
      "check": "dawqly_private.has_restaurant_role(restaurant_id, ARRAY['owner'::restaurant_role, 'manager'::restaurant_role, 'editor'::restaurant_role])"
    },
    {
      "table": "menu_item_ingredients",
      "name": "menu_item_ingredients_delete",
      "permissive": "PERMISSIVE",
      "roles": [
        "authenticated"
      ],
      "command": "DELETE",
      "using": "dawqly_private.has_restaurant_role(restaurant_id, ARRAY['owner'::restaurant_role, 'manager'::restaurant_role, 'editor'::restaurant_role])",
      "check": null
    },
    {
      "table": "menu_item_ingredients",
      "name": "menu_item_ingredients_insert",
      "permissive": "PERMISSIVE",
      "roles": [
        "authenticated"
      ],
      "command": "INSERT",
      "using": null,
      "check": "dawqly_private.has_restaurant_role(restaurant_id, ARRAY['owner'::restaurant_role, 'manager'::restaurant_role, 'editor'::restaurant_role])"
    },
    {
      "table": "menu_item_ingredients",
      "name": "menu_item_ingredients_public_read",
      "permissive": "PERMISSIVE",
      "roles": [
        "anon"
      ],
      "command": "SELECT",
      "using": "(is_published AND dawqly_private.restaurant_is_published(restaurant_id) AND (EXISTS ( SELECT 1\n   FROM menu_items p\n  WHERE ((p.restaurant_id = menu_item_ingredients.restaurant_id) AND (p.id = menu_item_ingredients.menu_item_id) AND p.is_published AND (EXISTS ( SELECT 1\n           FROM categories c\n          WHERE ((c.restaurant_id = p.restaurant_id) AND (c.id = p.category_id) AND c.is_published)))))) AND (EXISTS ( SELECT 1\n   FROM ingredients p\n  WHERE ((p.restaurant_id = menu_item_ingredients.restaurant_id) AND (p.id = menu_item_ingredients.ingredient_id) AND p.is_published))))",
      "check": null
    },
    {
      "table": "menu_item_ingredients",
      "name": "menu_item_ingredients_staff_read",
      "permissive": "PERMISSIVE",
      "roles": [
        "authenticated"
      ],
      "command": "SELECT",
      "using": "((is_published AND dawqly_private.restaurant_is_published(restaurant_id) AND (EXISTS ( SELECT 1\n   FROM menu_items p\n  WHERE ((p.restaurant_id = menu_item_ingredients.restaurant_id) AND (p.id = menu_item_ingredients.menu_item_id) AND p.is_published AND (EXISTS ( SELECT 1\n           FROM categories c\n          WHERE ((c.restaurant_id = p.restaurant_id) AND (c.id = p.category_id) AND c.is_published)))))) AND (EXISTS ( SELECT 1\n   FROM ingredients p\n  WHERE ((p.restaurant_id = menu_item_ingredients.restaurant_id) AND (p.id = menu_item_ingredients.ingredient_id) AND p.is_published)))) OR dawqly_private.has_restaurant_role(restaurant_id, ARRAY['owner'::restaurant_role, 'manager'::restaurant_role, 'editor'::restaurant_role]))",
      "check": null
    },
    {
      "table": "menu_item_ingredients",
      "name": "menu_item_ingredients_update",
      "permissive": "PERMISSIVE",
      "roles": [
        "authenticated"
      ],
      "command": "UPDATE",
      "using": "dawqly_private.has_restaurant_role(restaurant_id, ARRAY['owner'::restaurant_role, 'manager'::restaurant_role, 'editor'::restaurant_role])",
      "check": "dawqly_private.has_restaurant_role(restaurant_id, ARRAY['owner'::restaurant_role, 'manager'::restaurant_role, 'editor'::restaurant_role])"
    },
    {
      "table": "menu_item_modifier_groups",
      "name": "menu_item_modifier_groups_delete",
      "permissive": "PERMISSIVE",
      "roles": [
        "authenticated"
      ],
      "command": "DELETE",
      "using": "dawqly_private.has_restaurant_role(restaurant_id, ARRAY['owner'::restaurant_role, 'manager'::restaurant_role, 'editor'::restaurant_role])",
      "check": null
    },
    {
      "table": "menu_item_modifier_groups",
      "name": "menu_item_modifier_groups_insert",
      "permissive": "PERMISSIVE",
      "roles": [
        "authenticated"
      ],
      "command": "INSERT",
      "using": null,
      "check": "dawqly_private.has_restaurant_role(restaurant_id, ARRAY['owner'::restaurant_role, 'manager'::restaurant_role, 'editor'::restaurant_role])"
    },
    {
      "table": "menu_item_modifier_groups",
      "name": "menu_item_modifier_groups_public_read",
      "permissive": "PERMISSIVE",
      "roles": [
        "anon"
      ],
      "command": "SELECT",
      "using": "(is_published AND dawqly_private.restaurant_is_published(restaurant_id) AND (EXISTS ( SELECT 1\n   FROM menu_items p\n  WHERE ((p.restaurant_id = menu_item_modifier_groups.restaurant_id) AND (p.id = menu_item_modifier_groups.menu_item_id) AND p.is_published AND (EXISTS ( SELECT 1\n           FROM categories c\n          WHERE ((c.restaurant_id = p.restaurant_id) AND (c.id = p.category_id) AND c.is_published)))))) AND (EXISTS ( SELECT 1\n   FROM modifier_groups p\n  WHERE ((p.restaurant_id = menu_item_modifier_groups.restaurant_id) AND (p.id = menu_item_modifier_groups.modifier_group_id) AND p.is_published))))",
      "check": null
    },
    {
      "table": "menu_item_modifier_groups",
      "name": "menu_item_modifier_groups_staff_read",
      "permissive": "PERMISSIVE",
      "roles": [
        "authenticated"
      ],
      "command": "SELECT",
      "using": "((is_published AND dawqly_private.restaurant_is_published(restaurant_id) AND (EXISTS ( SELECT 1\n   FROM menu_items p\n  WHERE ((p.restaurant_id = menu_item_modifier_groups.restaurant_id) AND (p.id = menu_item_modifier_groups.menu_item_id) AND p.is_published AND (EXISTS ( SELECT 1\n           FROM categories c\n          WHERE ((c.restaurant_id = p.restaurant_id) AND (c.id = p.category_id) AND c.is_published)))))) AND (EXISTS ( SELECT 1\n   FROM modifier_groups p\n  WHERE ((p.restaurant_id = menu_item_modifier_groups.restaurant_id) AND (p.id = menu_item_modifier_groups.modifier_group_id) AND p.is_published)))) OR dawqly_private.has_restaurant_role(restaurant_id, ARRAY['owner'::restaurant_role, 'manager'::restaurant_role, 'editor'::restaurant_role]))",
      "check": null
    },
    {
      "table": "menu_item_modifier_groups",
      "name": "menu_item_modifier_groups_update",
      "permissive": "PERMISSIVE",
      "roles": [
        "authenticated"
      ],
      "command": "UPDATE",
      "using": "dawqly_private.has_restaurant_role(restaurant_id, ARRAY['owner'::restaurant_role, 'manager'::restaurant_role, 'editor'::restaurant_role])",
      "check": "dawqly_private.has_restaurant_role(restaurant_id, ARRAY['owner'::restaurant_role, 'manager'::restaurant_role, 'editor'::restaurant_role])"
    },
    {
      "table": "menu_items",
      "name": "menu_items_delete",
      "permissive": "PERMISSIVE",
      "roles": [
        "authenticated"
      ],
      "command": "DELETE",
      "using": "dawqly_private.has_restaurant_role(restaurant_id, ARRAY['owner'::restaurant_role, 'manager'::restaurant_role, 'editor'::restaurant_role])",
      "check": null
    },
    {
      "table": "menu_items",
      "name": "menu_items_insert",
      "permissive": "PERMISSIVE",
      "roles": [
        "authenticated"
      ],
      "command": "INSERT",
      "using": null,
      "check": "dawqly_private.has_restaurant_role(restaurant_id, ARRAY['owner'::restaurant_role, 'manager'::restaurant_role, 'editor'::restaurant_role])"
    },
    {
      "table": "menu_items",
      "name": "menu_items_public_read",
      "permissive": "PERMISSIVE",
      "roles": [
        "anon"
      ],
      "command": "SELECT",
      "using": "(is_published AND dawqly_private.restaurant_is_published(restaurant_id) AND (EXISTS ( SELECT 1\n   FROM categories p\n  WHERE ((p.restaurant_id = menu_items.restaurant_id) AND (p.id = menu_items.category_id) AND p.is_published))))",
      "check": null
    },
    {
      "table": "menu_items",
      "name": "menu_items_staff_read",
      "permissive": "PERMISSIVE",
      "roles": [
        "authenticated"
      ],
      "command": "SELECT",
      "using": "((is_published AND dawqly_private.restaurant_is_published(restaurant_id) AND (EXISTS ( SELECT 1\n   FROM categories p\n  WHERE ((p.restaurant_id = menu_items.restaurant_id) AND (p.id = menu_items.category_id) AND p.is_published)))) OR dawqly_private.has_restaurant_role(restaurant_id, ARRAY['owner'::restaurant_role, 'manager'::restaurant_role, 'editor'::restaurant_role]))",
      "check": null
    },
    {
      "table": "menu_items",
      "name": "menu_items_update",
      "permissive": "PERMISSIVE",
      "roles": [
        "authenticated"
      ],
      "command": "UPDATE",
      "using": "dawqly_private.has_restaurant_role(restaurant_id, ARRAY['owner'::restaurant_role, 'manager'::restaurant_role, 'editor'::restaurant_role])",
      "check": "dawqly_private.has_restaurant_role(restaurant_id, ARRAY['owner'::restaurant_role, 'manager'::restaurant_role, 'editor'::restaurant_role])"
    },
    {
      "table": "modifier_groups",
      "name": "modifier_groups_delete",
      "permissive": "PERMISSIVE",
      "roles": [
        "authenticated"
      ],
      "command": "DELETE",
      "using": "dawqly_private.has_restaurant_role(restaurant_id, ARRAY['owner'::restaurant_role, 'manager'::restaurant_role, 'editor'::restaurant_role])",
      "check": null
    },
    {
      "table": "modifier_groups",
      "name": "modifier_groups_insert",
      "permissive": "PERMISSIVE",
      "roles": [
        "authenticated"
      ],
      "command": "INSERT",
      "using": null,
      "check": "dawqly_private.has_restaurant_role(restaurant_id, ARRAY['owner'::restaurant_role, 'manager'::restaurant_role, 'editor'::restaurant_role])"
    },
    {
      "table": "modifier_groups",
      "name": "modifier_groups_public_read",
      "permissive": "PERMISSIVE",
      "roles": [
        "anon"
      ],
      "command": "SELECT",
      "using": "(is_published AND dawqly_private.restaurant_is_published(restaurant_id))",
      "check": null
    },
    {
      "table": "modifier_groups",
      "name": "modifier_groups_staff_read",
      "permissive": "PERMISSIVE",
      "roles": [
        "authenticated"
      ],
      "command": "SELECT",
      "using": "((is_published AND dawqly_private.restaurant_is_published(restaurant_id)) OR dawqly_private.has_restaurant_role(restaurant_id, ARRAY['owner'::restaurant_role, 'manager'::restaurant_role, 'editor'::restaurant_role]))",
      "check": null
    },
    {
      "table": "modifier_groups",
      "name": "modifier_groups_update",
      "permissive": "PERMISSIVE",
      "roles": [
        "authenticated"
      ],
      "command": "UPDATE",
      "using": "dawqly_private.has_restaurant_role(restaurant_id, ARRAY['owner'::restaurant_role, 'manager'::restaurant_role, 'editor'::restaurant_role])",
      "check": "dawqly_private.has_restaurant_role(restaurant_id, ARRAY['owner'::restaurant_role, 'manager'::restaurant_role, 'editor'::restaurant_role])"
    },
    {
      "table": "modifier_options",
      "name": "modifier_options_delete",
      "permissive": "PERMISSIVE",
      "roles": [
        "authenticated"
      ],
      "command": "DELETE",
      "using": "dawqly_private.has_restaurant_role(restaurant_id, ARRAY['owner'::restaurant_role, 'manager'::restaurant_role, 'editor'::restaurant_role])",
      "check": null
    },
    {
      "table": "modifier_options",
      "name": "modifier_options_insert",
      "permissive": "PERMISSIVE",
      "roles": [
        "authenticated"
      ],
      "command": "INSERT",
      "using": null,
      "check": "dawqly_private.has_restaurant_role(restaurant_id, ARRAY['owner'::restaurant_role, 'manager'::restaurant_role, 'editor'::restaurant_role])"
    },
    {
      "table": "modifier_options",
      "name": "modifier_options_public_read",
      "permissive": "PERMISSIVE",
      "roles": [
        "anon"
      ],
      "command": "SELECT",
      "using": "(is_published AND dawqly_private.restaurant_is_published(restaurant_id) AND (EXISTS ( SELECT 1\n   FROM modifier_groups p\n  WHERE ((p.restaurant_id = modifier_options.restaurant_id) AND (p.id = modifier_options.modifier_group_id) AND p.is_published))) AND ((ingredient_id IS NULL) OR (EXISTS ( SELECT 1\n   FROM ingredients p\n  WHERE ((p.restaurant_id = modifier_options.restaurant_id) AND (p.id = modifier_options.ingredient_id) AND p.is_published)))))",
      "check": null
    },
    {
      "table": "modifier_options",
      "name": "modifier_options_staff_read",
      "permissive": "PERMISSIVE",
      "roles": [
        "authenticated"
      ],
      "command": "SELECT",
      "using": "((is_published AND dawqly_private.restaurant_is_published(restaurant_id) AND (EXISTS ( SELECT 1\n   FROM modifier_groups p\n  WHERE ((p.restaurant_id = modifier_options.restaurant_id) AND (p.id = modifier_options.modifier_group_id) AND p.is_published))) AND ((ingredient_id IS NULL) OR (EXISTS ( SELECT 1\n   FROM ingredients p\n  WHERE ((p.restaurant_id = modifier_options.restaurant_id) AND (p.id = modifier_options.ingredient_id) AND p.is_published))))) OR dawqly_private.has_restaurant_role(restaurant_id, ARRAY['owner'::restaurant_role, 'manager'::restaurant_role, 'editor'::restaurant_role]))",
      "check": null
    },
    {
      "table": "modifier_options",
      "name": "modifier_options_update",
      "permissive": "PERMISSIVE",
      "roles": [
        "authenticated"
      ],
      "command": "UPDATE",
      "using": "dawqly_private.has_restaurant_role(restaurant_id, ARRAY['owner'::restaurant_role, 'manager'::restaurant_role, 'editor'::restaurant_role])",
      "check": "dawqly_private.has_restaurant_role(restaurant_id, ARRAY['owner'::restaurant_role, 'manager'::restaurant_role, 'editor'::restaurant_role])"
    },
    {
      "table": "profiles",
      "name": "own_profile_insert",
      "permissive": "PERMISSIVE",
      "roles": [
        "authenticated"
      ],
      "command": "INSERT",
      "using": null,
      "check": "(user_id = ( SELECT auth.uid() AS uid))"
    },
    {
      "table": "profiles",
      "name": "own_profile_read",
      "permissive": "PERMISSIVE",
      "roles": [
        "authenticated"
      ],
      "command": "SELECT",
      "using": "(user_id = ( SELECT auth.uid() AS uid))",
      "check": null
    },
    {
      "table": "profiles",
      "name": "own_profile_update",
      "permissive": "PERMISSIVE",
      "roles": [
        "authenticated"
      ],
      "command": "UPDATE",
      "using": "(user_id = ( SELECT auth.uid() AS uid))",
      "check": "(user_id = ( SELECT auth.uid() AS uid))"
    },
    {
      "table": "restaurant_memberships",
      "name": "membership_read",
      "permissive": "PERMISSIVE",
      "roles": [
        "authenticated"
      ],
      "command": "SELECT",
      "using": "((user_id = ( SELECT auth.uid() AS uid)) OR dawqly_private.has_restaurant_role(restaurant_id, ARRAY['owner'::restaurant_role, 'manager'::restaurant_role]))",
      "check": null
    },
    {
      "table": "restaurants",
      "name": "restaurant_operator_update",
      "permissive": "PERMISSIVE",
      "roles": [
        "authenticated"
      ],
      "command": "UPDATE",
      "using": "dawqly_private.has_restaurant_role(id, ARRAY['owner'::restaurant_role, 'manager'::restaurant_role])",
      "check": "dawqly_private.has_restaurant_role(id, ARRAY['owner'::restaurant_role, 'manager'::restaurant_role])"
    },
    {
      "table": "restaurants",
      "name": "restaurant_public_read",
      "permissive": "PERMISSIVE",
      "roles": [
        "anon"
      ],
      "command": "SELECT",
      "using": "is_published",
      "check": null
    },
    {
      "table": "restaurants",
      "name": "restaurant_staff_read",
      "permissive": "PERMISSIVE",
      "roles": [
        "authenticated"
      ],
      "command": "SELECT",
      "using": "(is_published OR dawqly_private.has_restaurant_role(id, ARRAY['owner'::restaurant_role, 'manager'::restaurant_role, 'editor'::restaurant_role]))",
      "check": null
    },
    {
      "table": "user_roles",
      "name": "own_app_role_read",
      "permissive": "PERMISSIVE",
      "roles": [
        "authenticated"
      ],
      "command": "SELECT",
      "using": "(user_id = ( SELECT auth.uid() AS uid))",
      "check": null
    }
  ],
  "triggers": [
    {
      "table": "branches",
      "name": "branches_audit",
      "definition": "CREATE TRIGGER branches_audit AFTER INSERT OR DELETE OR UPDATE ON public.branches FOR EACH ROW EXECUTE FUNCTION dawqly_private.audit_tenant_change()",
      "enabled": "O"
    },
    {
      "table": "branches",
      "name": "branches_identity",
      "definition": "CREATE TRIGGER branches_identity BEFORE UPDATE ON public.branches FOR EACH ROW EXECUTE FUNCTION dawqly_private.protect_identity_and_timestamp()",
      "enabled": "O"
    },
    {
      "table": "branches",
      "name": "branches_timezone",
      "definition": "CREATE TRIGGER branches_timezone BEFORE INSERT OR UPDATE ON public.branches FOR EACH ROW EXECUTE FUNCTION dawqly_private.validate_timezone()",
      "enabled": "O"
    },
    {
      "table": "business_hours",
      "name": "business_hours_audit",
      "definition": "CREATE TRIGGER business_hours_audit AFTER INSERT OR DELETE OR UPDATE ON public.business_hours FOR EACH ROW EXECUTE FUNCTION dawqly_private.audit_tenant_change()",
      "enabled": "O"
    },
    {
      "table": "business_hours",
      "name": "business_hours_identity",
      "definition": "CREATE TRIGGER business_hours_identity BEFORE UPDATE ON public.business_hours FOR EACH ROW EXECUTE FUNCTION dawqly_private.protect_identity_and_timestamp()",
      "enabled": "O"
    },
    {
      "table": "categories",
      "name": "categories_audit",
      "definition": "CREATE TRIGGER categories_audit AFTER INSERT OR DELETE OR UPDATE ON public.categories FOR EACH ROW EXECUTE FUNCTION dawqly_private.audit_tenant_change()",
      "enabled": "O"
    },
    {
      "table": "categories",
      "name": "categories_identity",
      "definition": "CREATE TRIGGER categories_identity BEFORE UPDATE ON public.categories FOR EACH ROW EXECUTE FUNCTION dawqly_private.protect_identity_and_timestamp()",
      "enabled": "O"
    },
    {
      "table": "delivery_zones",
      "name": "delivery_zones_audit",
      "definition": "CREATE TRIGGER delivery_zones_audit AFTER INSERT OR DELETE OR UPDATE ON public.delivery_zones FOR EACH ROW EXECUTE FUNCTION dawqly_private.audit_tenant_change()",
      "enabled": "O"
    },
    {
      "table": "delivery_zones",
      "name": "delivery_zones_identity",
      "definition": "CREATE TRIGGER delivery_zones_identity BEFORE UPDATE ON public.delivery_zones FOR EACH ROW EXECUTE FUNCTION dawqly_private.protect_identity_and_timestamp()",
      "enabled": "O"
    },
    {
      "table": "delivery_zones",
      "name": "delivery_zones_money",
      "definition": "CREATE TRIGGER delivery_zones_money BEFORE INSERT OR UPDATE ON public.delivery_zones FOR EACH ROW EXECUTE FUNCTION dawqly_private.validate_money('delivery_fee', 'minimum_order')",
      "enabled": "O"
    },
    {
      "table": "ingredients",
      "name": "ingredients_audit",
      "definition": "CREATE TRIGGER ingredients_audit AFTER INSERT OR DELETE OR UPDATE ON public.ingredients FOR EACH ROW EXECUTE FUNCTION dawqly_private.audit_tenant_change()",
      "enabled": "O"
    },
    {
      "table": "ingredients",
      "name": "ingredients_identity",
      "definition": "CREATE TRIGGER ingredients_identity BEFORE UPDATE ON public.ingredients FOR EACH ROW EXECUTE FUNCTION dawqly_private.protect_identity_and_timestamp()",
      "enabled": "O"
    },
    {
      "table": "menu_item_ingredients",
      "name": "menu_item_ingredients_audit",
      "definition": "CREATE TRIGGER menu_item_ingredients_audit AFTER INSERT OR DELETE OR UPDATE ON public.menu_item_ingredients FOR EACH ROW EXECUTE FUNCTION dawqly_private.audit_tenant_change()",
      "enabled": "O"
    },
    {
      "table": "menu_item_ingredients",
      "name": "menu_item_ingredients_identity",
      "definition": "CREATE TRIGGER menu_item_ingredients_identity BEFORE UPDATE ON public.menu_item_ingredients FOR EACH ROW EXECUTE FUNCTION dawqly_private.protect_identity_and_timestamp()",
      "enabled": "O"
    },
    {
      "table": "menu_item_modifier_groups",
      "name": "menu_item_modifier_groups_audit",
      "definition": "CREATE TRIGGER menu_item_modifier_groups_audit AFTER INSERT OR DELETE OR UPDATE ON public.menu_item_modifier_groups FOR EACH ROW EXECUTE FUNCTION dawqly_private.audit_tenant_change()",
      "enabled": "O"
    },
    {
      "table": "menu_item_modifier_groups",
      "name": "menu_item_modifier_groups_identity",
      "definition": "CREATE TRIGGER menu_item_modifier_groups_identity BEFORE UPDATE ON public.menu_item_modifier_groups FOR EACH ROW EXECUTE FUNCTION dawqly_private.protect_identity_and_timestamp()",
      "enabled": "O"
    },
    {
      "table": "menu_items",
      "name": "menu_items_audit",
      "definition": "CREATE TRIGGER menu_items_audit AFTER INSERT OR DELETE OR UPDATE ON public.menu_items FOR EACH ROW EXECUTE FUNCTION dawqly_private.audit_tenant_change()",
      "enabled": "O"
    },
    {
      "table": "menu_items",
      "name": "menu_items_identity",
      "definition": "CREATE TRIGGER menu_items_identity BEFORE UPDATE ON public.menu_items FOR EACH ROW EXECUTE FUNCTION dawqly_private.protect_identity_and_timestamp()",
      "enabled": "O"
    },
    {
      "table": "menu_items",
      "name": "menu_items_money",
      "definition": "CREATE TRIGGER menu_items_money BEFORE INSERT OR UPDATE ON public.menu_items FOR EACH ROW EXECUTE FUNCTION dawqly_private.validate_money('price')",
      "enabled": "O"
    },
    {
      "table": "modifier_groups",
      "name": "modifier_groups_audit",
      "definition": "CREATE TRIGGER modifier_groups_audit AFTER INSERT OR DELETE OR UPDATE ON public.modifier_groups FOR EACH ROW EXECUTE FUNCTION dawqly_private.audit_tenant_change()",
      "enabled": "O"
    },
    {
      "table": "modifier_groups",
      "name": "modifier_groups_identity",
      "definition": "CREATE TRIGGER modifier_groups_identity BEFORE UPDATE ON public.modifier_groups FOR EACH ROW EXECUTE FUNCTION dawqly_private.protect_identity_and_timestamp()",
      "enabled": "O"
    },
    {
      "table": "modifier_options",
      "name": "modifier_options_audit",
      "definition": "CREATE TRIGGER modifier_options_audit AFTER INSERT OR DELETE OR UPDATE ON public.modifier_options FOR EACH ROW EXECUTE FUNCTION dawqly_private.audit_tenant_change()",
      "enabled": "O"
    },
    {
      "table": "modifier_options",
      "name": "modifier_options_identity",
      "definition": "CREATE TRIGGER modifier_options_identity BEFORE UPDATE ON public.modifier_options FOR EACH ROW EXECUTE FUNCTION dawqly_private.protect_identity_and_timestamp()",
      "enabled": "O"
    },
    {
      "table": "modifier_options",
      "name": "modifier_options_money",
      "definition": "CREATE TRIGGER modifier_options_money BEFORE INSERT OR UPDATE ON public.modifier_options FOR EACH ROW EXECUTE FUNCTION dawqly_private.validate_money('price_delta')",
      "enabled": "O"
    },
    {
      "table": "restaurant_memberships",
      "name": "restaurant_memberships_audit",
      "definition": "CREATE TRIGGER restaurant_memberships_audit AFTER INSERT OR DELETE OR UPDATE ON public.restaurant_memberships FOR EACH ROW EXECUTE FUNCTION dawqly_private.audit_tenant_change()",
      "enabled": "O"
    },
    {
      "table": "restaurants",
      "name": "restaurants_audit",
      "definition": "CREATE TRIGGER restaurants_audit AFTER INSERT OR UPDATE ON public.restaurants FOR EACH ROW EXECUTE FUNCTION dawqly_private.audit_tenant_change()",
      "enabled": "O"
    },
    {
      "table": "restaurants",
      "name": "restaurants_guard",
      "definition": "CREATE TRIGGER restaurants_guard BEFORE UPDATE ON public.restaurants FOR EACH ROW EXECUTE FUNCTION dawqly_private.protect_restaurant()",
      "enabled": "O"
    }
  ],
  "indexes": [
    {
      "table": "audit_events",
      "name": "audit_events_pkey",
      "definition": "CREATE UNIQUE INDEX audit_events_pkey ON public.audit_events USING btree (id)"
    },
    {
      "table": "audit_events",
      "name": "audit_events_tenant_time",
      "definition": "CREATE INDEX audit_events_tenant_time ON public.audit_events USING btree (restaurant_id, occurred_at DESC)"
    },
    {
      "table": "branches",
      "name": "branches_pkey",
      "definition": "CREATE UNIQUE INDEX branches_pkey ON public.branches USING btree (id)"
    },
    {
      "table": "branches",
      "name": "branches_publication_lookup",
      "definition": "CREATE INDEX branches_publication_lookup ON public.branches USING btree (restaurant_id, is_published)"
    },
    {
      "table": "branches",
      "name": "branches_restaurant_id_id_key",
      "definition": "CREATE UNIQUE INDEX branches_restaurant_id_id_key ON public.branches USING btree (restaurant_id, id)"
    },
    {
      "table": "business_hours",
      "name": "business_hours_branch_id_lookup",
      "definition": "CREATE INDEX business_hours_branch_id_lookup ON public.business_hours USING btree (restaurant_id, branch_id)"
    },
    {
      "table": "business_hours",
      "name": "business_hours_pkey",
      "definition": "CREATE UNIQUE INDEX business_hours_pkey ON public.business_hours USING btree (id)"
    },
    {
      "table": "business_hours",
      "name": "business_hours_publication_lookup",
      "definition": "CREATE INDEX business_hours_publication_lookup ON public.business_hours USING btree (restaurant_id, is_published)"
    },
    {
      "table": "business_hours",
      "name": "business_hours_restaurant_id_branch_id_weekday_opens_at_key",
      "definition": "CREATE UNIQUE INDEX business_hours_restaurant_id_branch_id_weekday_opens_at_key ON public.business_hours USING btree (restaurant_id, branch_id, weekday, opens_at)"
    },
    {
      "table": "business_hours",
      "name": "business_hours_restaurant_id_id_key",
      "definition": "CREATE UNIQUE INDEX business_hours_restaurant_id_id_key ON public.business_hours USING btree (restaurant_id, id)"
    },
    {
      "table": "categories",
      "name": "categories_pkey",
      "definition": "CREATE UNIQUE INDEX categories_pkey ON public.categories USING btree (id)"
    },
    {
      "table": "categories",
      "name": "categories_publication_lookup",
      "definition": "CREATE INDEX categories_publication_lookup ON public.categories USING btree (restaurant_id, is_published)"
    },
    {
      "table": "categories",
      "name": "categories_restaurant_id_id_key",
      "definition": "CREATE UNIQUE INDEX categories_restaurant_id_id_key ON public.categories USING btree (restaurant_id, id)"
    },
    {
      "table": "currencies",
      "name": "currencies_pkey",
      "definition": "CREATE UNIQUE INDEX currencies_pkey ON public.currencies USING btree (code)"
    },
    {
      "table": "delivery_zones",
      "name": "delivery_zones_branch_id_lookup",
      "definition": "CREATE INDEX delivery_zones_branch_id_lookup ON public.delivery_zones USING btree (restaurant_id, branch_id)"
    },
    {
      "table": "delivery_zones",
      "name": "delivery_zones_pkey",
      "definition": "CREATE UNIQUE INDEX delivery_zones_pkey ON public.delivery_zones USING btree (id)"
    },
    {
      "table": "delivery_zones",
      "name": "delivery_zones_publication_lookup",
      "definition": "CREATE INDEX delivery_zones_publication_lookup ON public.delivery_zones USING btree (restaurant_id, is_published)"
    },
    {
      "table": "delivery_zones",
      "name": "delivery_zones_restaurant_id_id_key",
      "definition": "CREATE UNIQUE INDEX delivery_zones_restaurant_id_id_key ON public.delivery_zones USING btree (restaurant_id, id)"
    },
    {
      "table": "ingredients",
      "name": "ingredients_pkey",
      "definition": "CREATE UNIQUE INDEX ingredients_pkey ON public.ingredients USING btree (id)"
    },
    {
      "table": "ingredients",
      "name": "ingredients_publication_lookup",
      "definition": "CREATE INDEX ingredients_publication_lookup ON public.ingredients USING btree (restaurant_id, is_published)"
    },
    {
      "table": "ingredients",
      "name": "ingredients_restaurant_id_id_key",
      "definition": "CREATE UNIQUE INDEX ingredients_restaurant_id_id_key ON public.ingredients USING btree (restaurant_id, id)"
    },
    {
      "table": "menu_item_ingredients",
      "name": "menu_item_ingredients_ingredient_id_lookup",
      "definition": "CREATE INDEX menu_item_ingredients_ingredient_id_lookup ON public.menu_item_ingredients USING btree (restaurant_id, ingredient_id)"
    },
    {
      "table": "menu_item_ingredients",
      "name": "menu_item_ingredients_menu_item_id_lookup",
      "definition": "CREATE INDEX menu_item_ingredients_menu_item_id_lookup ON public.menu_item_ingredients USING btree (restaurant_id, menu_item_id)"
    },
    {
      "table": "menu_item_ingredients",
      "name": "menu_item_ingredients_pkey",
      "definition": "CREATE UNIQUE INDEX menu_item_ingredients_pkey ON public.menu_item_ingredients USING btree (id)"
    },
    {
      "table": "menu_item_ingredients",
      "name": "menu_item_ingredients_publication_lookup",
      "definition": "CREATE INDEX menu_item_ingredients_publication_lookup ON public.menu_item_ingredients USING btree (restaurant_id, is_published)"
    },
    {
      "table": "menu_item_ingredients",
      "name": "menu_item_ingredients_restaurant_id_id_key",
      "definition": "CREATE UNIQUE INDEX menu_item_ingredients_restaurant_id_id_key ON public.menu_item_ingredients USING btree (restaurant_id, id)"
    },
    {
      "table": "menu_item_ingredients",
      "name": "menu_item_ingredients_restaurant_id_menu_item_id_ingredient_key",
      "definition": "CREATE UNIQUE INDEX menu_item_ingredients_restaurant_id_menu_item_id_ingredient_key ON public.menu_item_ingredients USING btree (restaurant_id, menu_item_id, ingredient_id)"
    },
    {
      "table": "menu_item_modifier_groups",
      "name": "menu_item_modifier_groups_menu_item_id_lookup",
      "definition": "CREATE INDEX menu_item_modifier_groups_menu_item_id_lookup ON public.menu_item_modifier_groups USING btree (restaurant_id, menu_item_id)"
    },
    {
      "table": "menu_item_modifier_groups",
      "name": "menu_item_modifier_groups_modifier_group_id_lookup",
      "definition": "CREATE INDEX menu_item_modifier_groups_modifier_group_id_lookup ON public.menu_item_modifier_groups USING btree (restaurant_id, modifier_group_id)"
    },
    {
      "table": "menu_item_modifier_groups",
      "name": "menu_item_modifier_groups_pkey",
      "definition": "CREATE UNIQUE INDEX menu_item_modifier_groups_pkey ON public.menu_item_modifier_groups USING btree (id)"
    },
    {
      "table": "menu_item_modifier_groups",
      "name": "menu_item_modifier_groups_publication_lookup",
      "definition": "CREATE INDEX menu_item_modifier_groups_publication_lookup ON public.menu_item_modifier_groups USING btree (restaurant_id, is_published)"
    },
    {
      "table": "menu_item_modifier_groups",
      "name": "menu_item_modifier_groups_restaurant_id_id_key",
      "definition": "CREATE UNIQUE INDEX menu_item_modifier_groups_restaurant_id_id_key ON public.menu_item_modifier_groups USING btree (restaurant_id, id)"
    },
    {
      "table": "menu_item_modifier_groups",
      "name": "menu_item_modifier_groups_restaurant_id_menu_item_id_modifi_key",
      "definition": "CREATE UNIQUE INDEX menu_item_modifier_groups_restaurant_id_menu_item_id_modifi_key ON public.menu_item_modifier_groups USING btree (restaurant_id, menu_item_id, modifier_group_id)"
    },
    {
      "table": "menu_items",
      "name": "menu_items_category_id_lookup",
      "definition": "CREATE INDEX menu_items_category_id_lookup ON public.menu_items USING btree (restaurant_id, category_id)"
    },
    {
      "table": "menu_items",
      "name": "menu_items_pkey",
      "definition": "CREATE UNIQUE INDEX menu_items_pkey ON public.menu_items USING btree (id)"
    },
    {
      "table": "menu_items",
      "name": "menu_items_publication_lookup",
      "definition": "CREATE INDEX menu_items_publication_lookup ON public.menu_items USING btree (restaurant_id, is_published)"
    },
    {
      "table": "menu_items",
      "name": "menu_items_restaurant_id_id_key",
      "definition": "CREATE UNIQUE INDEX menu_items_restaurant_id_id_key ON public.menu_items USING btree (restaurant_id, id)"
    },
    {
      "table": "modifier_groups",
      "name": "modifier_groups_pkey",
      "definition": "CREATE UNIQUE INDEX modifier_groups_pkey ON public.modifier_groups USING btree (id)"
    },
    {
      "table": "modifier_groups",
      "name": "modifier_groups_publication_lookup",
      "definition": "CREATE INDEX modifier_groups_publication_lookup ON public.modifier_groups USING btree (restaurant_id, is_published)"
    },
    {
      "table": "modifier_groups",
      "name": "modifier_groups_restaurant_id_id_key",
      "definition": "CREATE UNIQUE INDEX modifier_groups_restaurant_id_id_key ON public.modifier_groups USING btree (restaurant_id, id)"
    },
    {
      "table": "modifier_options",
      "name": "modifier_options_ingredient_id_lookup",
      "definition": "CREATE INDEX modifier_options_ingredient_id_lookup ON public.modifier_options USING btree (restaurant_id, ingredient_id)"
    },
    {
      "table": "modifier_options",
      "name": "modifier_options_modifier_group_id_lookup",
      "definition": "CREATE INDEX modifier_options_modifier_group_id_lookup ON public.modifier_options USING btree (restaurant_id, modifier_group_id)"
    },
    {
      "table": "modifier_options",
      "name": "modifier_options_pkey",
      "definition": "CREATE UNIQUE INDEX modifier_options_pkey ON public.modifier_options USING btree (id)"
    },
    {
      "table": "modifier_options",
      "name": "modifier_options_publication_lookup",
      "definition": "CREATE INDEX modifier_options_publication_lookup ON public.modifier_options USING btree (restaurant_id, is_published)"
    },
    {
      "table": "modifier_options",
      "name": "modifier_options_restaurant_id_id_key",
      "definition": "CREATE UNIQUE INDEX modifier_options_restaurant_id_id_key ON public.modifier_options USING btree (restaurant_id, id)"
    },
    {
      "table": "profiles",
      "name": "profiles_pkey",
      "definition": "CREATE UNIQUE INDEX profiles_pkey ON public.profiles USING btree (user_id)"
    },
    {
      "table": "restaurant_memberships",
      "name": "restaurant_memberships_pkey",
      "definition": "CREATE UNIQUE INDEX restaurant_memberships_pkey ON public.restaurant_memberships USING btree (restaurant_id, user_id)"
    },
    {
      "table": "restaurant_memberships",
      "name": "restaurant_memberships_user_lookup",
      "definition": "CREATE INDEX restaurant_memberships_user_lookup ON public.restaurant_memberships USING btree (user_id, restaurant_id, role)"
    },
    {
      "table": "restaurants",
      "name": "restaurants_currency_code_lookup",
      "definition": "CREATE INDEX restaurants_currency_code_lookup ON public.restaurants USING btree (currency_code)"
    },
    {
      "table": "restaurants",
      "name": "restaurants_pkey",
      "definition": "CREATE UNIQUE INDEX restaurants_pkey ON public.restaurants USING btree (id)"
    },
    {
      "table": "restaurants",
      "name": "restaurants_slug_key",
      "definition": "CREATE UNIQUE INDEX restaurants_slug_key ON public.restaurants USING btree (slug)"
    },
    {
      "table": "user_roles",
      "name": "user_roles_pkey",
      "definition": "CREATE UNIQUE INDEX user_roles_pkey ON public.user_roles USING btree (user_id, role)"
    }
  ],
  "functions": [
    {
      "signature": "dawqly_private.audit_tenant_change()",
      "owner": "postgres",
      "language": "plpgsql",
      "security_definer": true,
      "settings": [
        "search_path=\"\""
      ],
      "source_normalized": "DECLAREv_rowjsonb;v_tenantuuid;v_entitytext;BEGINIFTG_OP='DELETE'THENv_row:=to_jsonb(OLD);ELSEv_row:=to_jsonb(NEW);ENDIF;IFTG_TABLE_NAME='restaurants'THENv_tenant:=(v_row->>'id')::uuid;ELSEv_tenant:=(v_row->>'restaurant_id')::uuid;ENDIF;v_entity:=COALESCE(v_row->>'id',v_row->>'user_id');INSERTINTOpublic.audit_events(restaurant_id,actor_user_id,entity_type,entity_id,action)VALUES(v_tenant,auth.uid(),TG_TABLE_NAME,v_entity,TG_OP);RETURNNULL;END;"
    },
    {
      "signature": "dawqly_private.has_restaurant_role(uuid,restaurant_role[])",
      "owner": "postgres",
      "language": "sql",
      "security_definer": true,
      "settings": [
        "search_path=\"\""
      ],
      "source_normalized": "SELECTEXISTS(SELECT1FROMpublic.restaurant_membershipsmWHEREm.restaurant_id=p_restaurant_idANDm.user_id=(SELECTauth.uid())ANDm.role=ANY(p_roles));"
    },
    {
      "signature": "dawqly_private.is_platform_admin()",
      "owner": "postgres",
      "language": "sql",
      "security_definer": true,
      "settings": [
        "search_path=\"\""
      ],
      "source_normalized": "SELECTEXISTS(SELECT1FROMpublic.user_rolesWHEREuser_id=(SELECTauth.uid())ANDrole='admin');"
    },
    {
      "signature": "dawqly_private.protect_identity_and_timestamp()",
      "owner": "postgres",
      "language": "plpgsql",
      "security_definer": false,
      "settings": [
        "search_path=\"\""
      ],
      "source_normalized": "BEGINIFNEW.idISDISTINCTFROMOLD.idORNEW.restaurant_idISDISTINCTFROMOLD.restaurant_idTHENRAISEEXCEPTION'Tenantandentityidentityareimmutable'USINGERRCODE='23514';ENDIF;NEW.created_at:=OLD.created_at;NEW.updated_at:=now();RETURNNEW;END;"
    },
    {
      "signature": "dawqly_private.protect_restaurant()",
      "owner": "postgres",
      "language": "plpgsql",
      "security_definer": true,
      "settings": [
        "search_path=\"\""
      ],
      "source_normalized": "BEGINIFNEW.idISDISTINCTFROMOLD.idTHENRAISEEXCEPTION'Restaurantidentityisimmutable'USINGERRCODE='23514';ENDIF;IFNEW.currency_codeISDISTINCTFROMOLD.currency_codeAND(EXISTS(SELECT1FROMpublic.menu_itemsWHERErestaurant_id=OLD.id)OREXISTS(SELECT1FROMpublic.modifier_optionsWHERErestaurant_id=OLD.id)OREXISTS(SELECT1FROMpublic.delivery_zonesWHERErestaurant_id=OLD.id))THENRAISEEXCEPTION'Currencycannotchangewhilepricedcatalogrowsexist'USINGERRCODE='23514';ENDIF;NEW.created_at:=OLD.created_at;NEW.updated_at:=now();RETURNNEW;END;"
    },
    {
      "signature": "dawqly_private.restaurant_is_published(uuid)",
      "owner": "postgres",
      "language": "sql",
      "security_definer": false,
      "settings": [
        "search_path=\"\""
      ],
      "source_normalized": "SELECTEXISTS(SELECT1FROMpublic.restaurantsWHEREid=p_restaurant_idANDis_published);"
    },
    {
      "signature": "dawqly_private.validate_money()",
      "owner": "postgres",
      "language": "plpgsql",
      "security_definer": true,
      "settings": [
        "search_path=\"\""
      ],
      "source_normalized": "DECLAREv_unitssmallint;v_valuenumeric;v_columntext;BEGINSELECTc.minor_unitsINTOv_unitsFROMpublic.restaurantsrJOINpublic.currenciescONc.code=r.currency_codeWHEREr.id=NEW.restaurant_idFORSHAREOFr;IFv_unitsISNULLTHENRAISEEXCEPTION'Unknownrestaurantcurrency'USINGERRCODE='23503';ENDIF;FOREACHv_columnINARRAYTG_ARGVLOOPv_value:=(to_jsonb(NEW)->>v_column)::numeric;IFv_valueISDISTINCTFROMtrunc(v_value,v_units)THENRAISEEXCEPTION'Amountexceedscurrencyminorunits'USINGERRCODE='23514';ENDIF;ENDLOOP;RETURNNEW;END;"
    },
    {
      "signature": "dawqly_private.validate_timezone()",
      "owner": "postgres",
      "language": "plpgsql",
      "security_definer": false,
      "settings": [
        "search_path=\"\""
      ],
      "source_normalized": "BEGINIFNOTEXISTS(SELECT1FROMpg_catalog.pg_timezone_namesWHEREname=NEW.timezone)THENRAISEEXCEPTION'Unknowntimezone'USINGERRCODE='23514';ENDIF;RETURNNEW;END;"
    },
    {
      "signature": "create_restaurant(text,text,text,text)",
      "owner": "postgres",
      "language": "plpgsql",
      "security_definer": true,
      "settings": [
        "search_path=\"\""
      ],
      "source_normalized": "DECLAREv_useruuid:=auth.uid();v_restaurantuuid;BEGINIFv_userISNULLTHENRAISEEXCEPTION'Signinrequired'USINGERRCODE='42501';ENDIF;INSERTINTOpublic.restaurants(slug,name_ar,name_en,currency_code)VALUES(p_slug,p_name_ar,p_name_en,p_currency_code)RETURNINGidINTOv_restaurant;INSERTINTOpublic.restaurant_memberships(restaurant_id,user_id,role)VALUES(v_restaurant,v_user,'owner');RETURNv_restaurant;END;"
    },
    {
      "signature": "set_restaurant_member(uuid,uuid,restaurant_role)",
      "owner": "postgres",
      "language": "plpgsql",
      "security_definer": true,
      "settings": [
        "search_path=\"\""
      ],
      "source_normalized": "BEGINPERFORM1FROMpublic.restaurantsWHEREid=p_restaurant_idFORUPDATE;IFNOTdawqly_private.has_restaurant_role(p_restaurant_id,ARRAY['owner']::public.restaurant_role[])THENRAISEEXCEPTION'Owneraccessrequired'USINGERRCODE='42501';ENDIF;IFp_role='owner'OREXISTS(SELECT1FROMpublic.restaurant_membershipsWHERErestaurant_id=p_restaurant_idANDuser_id=p_user_idANDrole='owner')THENRAISEEXCEPTION'Ownermembershipcannotbeassignedorchangedbythisfunction'USINGERRCODE='42501';ENDIF;IFp_roleISNULLTHENDELETEFROMpublic.restaurant_membershipsWHERErestaurant_id=p_restaurant_idANDuser_id=p_user_id;ELSEINSERTINTOpublic.restaurant_memberships(restaurant_id,user_id,role)VALUES(p_restaurant_id,p_user_id,p_role)ONCONFLICT(restaurant_id,user_id)DOUPDATESETrole=EXCLUDED.role;ENDIF;END;"
    }
  ],
  "types": [
    {
      "schema": "public",
      "name": "app_role",
      "owner": "postgres",
      "kind": "e",
      "base_type": null,
      "not_null": false,
      "enum_labels": [
        "admin"
      ]
    },
    {
      "schema": "public",
      "name": "restaurant_role",
      "owner": "postgres",
      "kind": "e",
      "base_type": null,
      "not_null": false,
      "enum_labels": [
        "owner",
        "manager",
        "editor"
      ]
    }
  ],
  "sequences": [
    {
      "schema": "public",
      "name": "audit_events_id_seq",
      "owner": "postgres",
      "data_type": "bigint",
      "start": "1",
      "increment": "1",
      "min": "1",
      "max": "9223372036854775807",
      "cache": "1",
      "cycle": false,
      "attached_table": "audit_events",
      "attached_column": "id",
      "dependency_type": "i"
    }
  ],
  "schemas": [
    {
      "name": "dawqly_private",
      "owner": "postgres"
    },
    {
      "name": "public",
      "owner": "pg_database_owner"
    }
  ]
}$f16_snapshot$::jsonb;
  v_actual jsonb;
BEGIN
  SELECT jsonb_build_object(
    'tables',coalesce((
      SELECT jsonb_agg(jsonb_build_object(
        'table',c.relname,
        'rls',c.relrowsecurity,
        'force_rls',c.relforcerowsecurity,
        'columns',(
          SELECT coalesce(jsonb_agg(jsonb_build_object(
            'name',a.attname,
            'type',format_type(a.atttypid,a.atttypmod),
            'not_null',a.attnotnull,
            'default',pg_get_expr(d.adbin,d.adrelid)
          ) ORDER BY a.attnum),'[]'::jsonb)
          FROM pg_attribute a
          LEFT JOIN pg_attrdef d ON d.adrelid=a.attrelid AND d.adnum=a.attnum
          WHERE a.attrelid=c.oid AND a.attnum>0 AND NOT a.attisdropped
        )
      ) ORDER BY c.relname)
      FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
      WHERE n.nspname='public' AND c.relkind IN ('r','p')
    ),'[]'::jsonb),
    'constraints',coalesce((
      SELECT jsonb_agg(jsonb_build_object(
        'table',c.relname,'name',con.conname,'type',con.contype,
        'definition',pg_get_constraintdef(con.oid),'validated',con.convalidated
      ) ORDER BY c.relname,con.conname)
      FROM pg_constraint con JOIN pg_class c ON c.oid=con.conrelid
      JOIN pg_namespace n ON n.oid=c.relnamespace
      WHERE n.nspname='public'
    ),'[]'::jsonb),
    'policies',coalesce((
      SELECT jsonb_agg(jsonb_build_object(
        'table',tablename,'name',policyname,'permissive',permissive,
        'roles',to_jsonb(ARRAY(SELECT unnest(roles) ORDER BY 1)),
        'command',cmd,'using',qual,'check',with_check
      ) ORDER BY tablename,policyname)
      FROM pg_policies
      WHERE schemaname='public'
    ),'[]'::jsonb),
    'triggers',coalesce((
      SELECT jsonb_agg(jsonb_build_object(
        'table',c.relname,'name',t.tgname,
        'definition',pg_get_triggerdef(t.oid),'enabled',t.tgenabled
      ) ORDER BY c.relname,t.tgname)
      FROM pg_trigger t JOIN pg_class c ON c.oid=t.tgrelid
      JOIN pg_namespace n ON n.oid=c.relnamespace
      WHERE NOT t.tgisinternal AND n.nspname='public'
    ),'[]'::jsonb),
    'indexes',coalesce((
      SELECT jsonb_agg(jsonb_build_object(
        'table',tablename,'name',indexname,'definition',indexdef
      ) ORDER BY tablename,indexname)
      FROM pg_indexes
      WHERE schemaname='public'
    ),'[]'::jsonb),
    'functions',coalesce((
      SELECT jsonb_agg(jsonb_build_object(
        'signature',p.oid::regprocedure::text,
        'owner',pg_get_userbyid(p.proowner),
        'language',l.lanname,
        'security_definer',p.prosecdef,
        'settings',p.proconfig,
        'source_normalized',regexp_replace(regexp_replace(p.prosrc, '--[^' || chr(10) || ']*', '', 'g'), '[[:space:]]+', '', 'g')
      ) ORDER BY n.nspname,p.proname,pg_get_function_identity_arguments(p.oid))
      FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
      JOIN pg_language l ON l.oid=p.prolang
      WHERE n.nspname IN ('public','dawqly_private')
    ),'[]'::jsonb)
  ) INTO v_actual;

  IF v_actual IS DISTINCT FROM v_expected THEN
    RAISE EXCEPTION 'F16 production foundation catalog comparison failed'
      USING DETAIL = 'Top-level equality: tables=' || ((v_expected->'tables') = (v_actual->'tables'))::text
        || ', constraints=' || ((v_expected->'constraints') = (v_actual->'constraints'))::text
        || ', policies=' || ((v_expected->'policies') = (v_actual->'policies'))::text
        || ', triggers=' || ((v_expected->'triggers') = (v_actual->'triggers'))::text
        || ', indexes=' || ((v_expected->'indexes') = (v_actual->'indexes'))::text
        || ', functions=' || ((v_expected->'functions') = (v_actual->'functions'))::text
        || '. Expected sizes: '
        || jsonb_build_object(
          'tables',jsonb_array_length(v_expected->'tables'),
          'constraints',jsonb_array_length(v_expected->'constraints'),
          'policies',jsonb_array_length(v_expected->'policies'),
          'triggers',jsonb_array_length(v_expected->'triggers'),
          'indexes',jsonb_array_length(v_expected->'indexes'),
          'functions',jsonb_array_length(v_expected->'functions')
        )::text
        || '; actual sizes: '
        || jsonb_build_object(
          'tables',jsonb_array_length(v_actual->'tables'),
          'constraints',jsonb_array_length(v_actual->'constraints'),
          'policies',jsonb_array_length(v_actual->'policies'),
          'triggers',jsonb_array_length(v_actual->'triggers'),
          'indexes',jsonb_array_length(v_actual->'indexes'),
          'functions',jsonb_array_length(v_actual->'functions')
        )::text;
  END IF;
END
$verify$;

SELECT 'F16 Production foundation catalog snapshot matched exactly' AS result;
