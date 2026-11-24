ALTER TABLE obal_members DROP CONSTRAINT IF EXISTS obal_members_role_check;
ALTER TABLE obal_members ADD CONSTRAINT obal_members_role_check CHECK(role IN ('Dirección','Administración','Coordinación','Caja','Compras y stock','Depósito'));
