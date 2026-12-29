-- MenuYApp: una sola base de datos para todos los restaurantes. Se puede ejecutar varias veces sin perder datos.
CREATE TABLE IF NOT EXISTS schema_version (version INT PRIMARY KEY, applied_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
CREATE TABLE IF NOT EXISTS tenants (
  id INT UNSIGNED PRIMARY KEY AUTO_INCREMENT,
  slug VARCHAR(40) NOT NULL UNIQUE,
  name VARCHAR(60) NOT NULL,
  country CHAR(2) NOT NULL DEFAULT 'CO',
  currency CHAR(3) NOT NULL DEFAULT 'COP',
  lang CHAR(2) NOT NULL DEFAULT 'es',
  template VARCHAR(20) NOT NULL DEFAULT 'brasa',
  status ENUM('active','archived') NOT NULL DEFAULT 'active',
  is_demo BOOLEAN NOT NULL DEFAULT FALSE,
  created_by CHAR(36) NULL,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  INDEX idx_tenants_created (created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
CREATE TABLE IF NOT EXISTS accounts (id CHAR(36) PRIMARY KEY, email VARCHAR(255) NOT NULL UNIQUE, display_name VARCHAR(60) NULL, password_hash VARCHAR(255) NULL, session_version INT NOT NULL DEFAULT 0, is_superadmin BOOLEAN NOT NULL DEFAULT FALSE, created_in INT UNSIGNED NULL, email_verified_at DATETIME NULL, lang CHAR(2) NOT NULL DEFAULT 'es', created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP, last_sign_in DATETIME NULL) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
CREATE TABLE IF NOT EXISTS user_roles (tenant_id INT UNSIGNED NOT NULL, user_id CHAR(36) NOT NULL, branch_id CHAR(36) NULL, role ENUM('owner','admin','staff','caja','cocina','domiciliario','mesero') NOT NULL, PRIMARY KEY (tenant_id,user_id), INDEX (user_id), FOREIGN KEY (tenant_id) REFERENCES tenants(id) ON DELETE CASCADE, FOREIGN KEY (user_id) REFERENCES accounts(id) ON DELETE CASCADE) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
-- Quién espera entrar a un equipo con una cuenta que ya existía: sin su clave (o su correo comprobado) no tiene ningún rol.
CREATE TABLE IF NOT EXISTS team_invites (tenant_id INT UNSIGNED NOT NULL, user_id CHAR(36) NOT NULL, role ENUM('owner','admin','staff','caja','cocina','domiciliario','mesero') NOT NULL, name VARCHAR(60) NOT NULL DEFAULT '', key_hash VARCHAR(255) NOT NULL, expires_at DATETIME NOT NULL, PRIMARY KEY (tenant_id,user_id), INDEX (user_id), FOREIGN KEY (tenant_id) REFERENCES tenants(id) ON DELETE CASCADE, FOREIGN KEY (user_id) REFERENCES accounts(id) ON DELETE CASCADE) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
CREATE TABLE IF NOT EXISTS sessions (token_hash CHAR(64) PRIMARY KEY, user_id CHAR(36) NOT NULL, version INT NOT NULL, expires_at DATETIME NOT NULL, FOREIGN KEY (user_id) REFERENCES accounts(id) ON DELETE CASCADE, INDEX (expires_at)) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
CREATE TABLE IF NOT EXISTS password_resets (token_hash CHAR(64) PRIMARY KEY, user_id CHAR(36) NOT NULL, expires_at DATETIME NOT NULL, FOREIGN KEY (user_id) REFERENCES accounts(id) ON DELETE CASCADE) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
CREATE TABLE IF NOT EXISTS menu_items (tenant_id INT UNSIGNED NOT NULL, id VARCHAR(100) NOT NULL, category_id VARCHAR(80) NOT NULL, name VARCHAR(80) NOT NULL, price INT UNSIGNED NOT NULL, cost INT UNSIGNED NULL, description VARCHAR(400) NULL, tag VARCHAR(30) NULL, serves VARCHAR(30) NULL, img VARCHAR(500) NULL, options JSON NULL, model JSON NULL, i18n JSON NULL, visible BOOLEAN NOT NULL DEFAULT TRUE, sold_out BOOLEAN NOT NULL DEFAULT FALSE, sort INT NOT NULL DEFAULT 0, PRIMARY KEY (tenant_id,id), FOREIGN KEY (tenant_id) REFERENCES tenants(id) ON DELETE CASCADE) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
CREATE TABLE IF NOT EXISTS menu_stock (tenant_id INT UNSIGNED NOT NULL, item_id VARCHAR(100) NOT NULL, sold_out BOOLEAN NOT NULL DEFAULT FALSE, PRIMARY KEY (tenant_id,item_id), FOREIGN KEY (tenant_id) REFERENCES tenants(id) ON DELETE CASCADE) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
CREATE TABLE IF NOT EXISTS site_settings (tenant_id INT UNSIGNED NOT NULL, `key` VARCHAR(60) NOT NULL, value MEDIUMTEXT NULL, PRIMARY KEY (tenant_id,`key`), FOREIGN KEY (tenant_id) REFERENCES tenants(id) ON DELETE CASCADE) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
CREATE TABLE IF NOT EXISTS orders (
  tenant_id INT UNSIGNED NOT NULL,
  branch_id CHAR(36) NULL,
  id CHAR(36) PRIMARY KEY,
  client_token CHAR(36) NOT NULL,
  code VARCHAR(12) NULL,
  customer_name VARCHAR(60) NOT NULL,
  customer_phone VARCHAR(20) NOT NULL,
  delivery ENUM('mesa','domicilio','recoger') NOT NULL,
  table_number VARCHAR(10) NOT NULL DEFAULT '',
  address VARCHAR(140) NOT NULL DEFAULT '',
  payment VARCHAR(20) NOT NULL,
  cash_with VARCHAR(12) NOT NULL DEFAULT '',
  notes VARCHAR(200) NOT NULL DEFAULT '',
  status ENUM('pending','confirmed','cancelled') NOT NULL DEFAULT 'pending',
  total INT UNSIGNED NOT NULL,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  confirmed_at DATETIME(3) NULL,
  updated_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  is_demo BOOLEAN NOT NULL DEFAULT FALSE,
  wa_received_at DATETIME(3) NULL,
  tip INT UNSIGNED NOT NULL DEFAULT 0,
  tip_percent TINYINT UNSIGNED NULL,
  tip_by ENUM('none','client','cashier') NOT NULL DEFAULT 'none',
  kitchen ENUM('none','pending','preparing','done') NOT NULL DEFAULT 'none',
  kitchen_sent_at DATETIME(3) NULL,
  kitchen_started_at DATETIME(3) NULL,
  kitchen_done_at DATETIME(3) NULL,
  courier_id CHAR(36) NULL,
  dispatched_at DATETIME(3) NULL,
  delivered_at DATETIME(3) NULL,
  receipt_id CHAR(36) NULL,
  cancel_reason VARCHAR(160) NOT NULL DEFAULT '',
  privacy_version VARCHAR(10) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NULL,
  tab_id CHAR(36) NULL,
  round_no TINYINT UNSIGNED NULL,
  source ENUM('web','mesero') NOT NULL DEFAULT 'web',
  waiter_id CHAR(36) NULL,
  served_at DATETIME(3) NULL,
  comanda_printed_at DATETIME(3) NULL,
  courier_collected_at DATETIME(3) NULL,
  courier_collected_method VARCHAR(20) NULL,
  courier_collected_amount INT UNSIGNED NULL,
  online_paid_at DATETIME(3) NULL,
  online_ref VARCHAR(100) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NULL,
  UNIQUE KEY uq_orders_token (tenant_id,client_token),
  UNIQUE KEY uq_orders_code (tenant_id,code),
  INDEX idx_orders_tab (tab_id),
  INDEX idx_orders_receipt (receipt_id),
  INDEX idx_orders_kitchen (tenant_id,kitchen,kitchen_sent_at),
  INDEX idx_orders_created (tenant_id,created_at),
  INDEX idx_orders_courier (tenant_id,courier_id),
  FOREIGN KEY (tenant_id) REFERENCES tenants(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
CREATE TABLE IF NOT EXISTS order_items (
  id CHAR(36) PRIMARY KEY,
  order_id CHAR(36) NOT NULL,
  item_id VARCHAR(100) NOT NULL,
  category_id VARCHAR(80) NOT NULL,
  name VARCHAR(160) NOT NULL,
  unit_base_price INT UNSIGNED NOT NULL,
  unit_cost INT UNSIGNED NULL,
  quantity INT UNSIGNED NOT NULL,
  unit_addons_total INT UNSIGNED NOT NULL DEFAULT 0,
  line_total INT UNSIGNED NOT NULL,
  addons JSON NOT NULL,
  note VARCHAR(120) NOT NULL DEFAULT '',
  FOREIGN KEY (order_id) REFERENCES orders(id) ON DELETE CASCADE,
  INDEX idx_order_items_order (order_id),
  INDEX idx_order_items_item (item_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Suscripción y pagos independientes: nunca sobrescribir registros existentes.
CREATE TABLE IF NOT EXISTS subscriptions (
  tenant_id INT UNSIGNED PRIMARY KEY,
  plan ENUM('esencial','pro','multi','ar') NOT NULL DEFAULT 'pro',
  started_at DATE NOT NULL,
  paid_until DATE NOT NULL,
  cycle_end DATE NOT NULL,
  site_mode VARCHAR(10) NOT NULL DEFAULT 'full',
  landing_bonus BOOLEAN NOT NULL DEFAULT FALSE,
  extra_branches INT UNSIGNED NOT NULL DEFAULT 0,
  updated_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
CREATE TABLE IF NOT EXISTS payments (
  tenant_id INT UNSIGNED NOT NULL,
  id CHAR(36) PRIMARY KEY,
  reference VARCHAR(80) NOT NULL UNIQUE,
  invoice_no INT UNSIGNED NOT NULL AUTO_INCREMENT UNIQUE,
  concept VARCHAR(255) NOT NULL,
  months INT UNSIGNED NOT NULL DEFAULT 1,
  amount INT UNSIGNED NOT NULL,
  method ENUM('wompi','nequi','bancolombia','daviplata','efectivo','transferencia','promocion','breb') NOT NULL,
  status ENUM('pending','paid','failed') NOT NULL DEFAULT 'pending',
  created_by CHAR(36) NULL,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  paid_at DATETIME(3) NULL,
  period_start DATE NULL,
  period_end DATE NULL,
  notify_status VARCHAR(40) NULL, payload JSON NULL, promo_id VARCHAR(36) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NULL,
  INDEX idx_payments_created (tenant_id,created_at),
  FOREIGN KEY (tenant_id) REFERENCES tenants(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Caja, comprobantes de caja, cocina y domicilios (Fase 1).
CREATE TABLE IF NOT EXISTS counters (tenant_id INT UNSIGNED NOT NULL, name VARCHAR(30) NOT NULL, value INT UNSIGNED NOT NULL DEFAULT 0, PRIMARY KEY (tenant_id,name), FOREIGN KEY (tenant_id) REFERENCES tenants(id) ON DELETE CASCADE) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
CREATE TABLE IF NOT EXISTS cash_sessions (
  tenant_id INT UNSIGNED NOT NULL,
  branch_id CHAR(36) NULL,
  id CHAR(36) PRIMARY KEY,
  opened_by CHAR(36) NOT NULL,
  opened_at DATETIME(3) NOT NULL,
  opening_cash INT UNSIGNED NOT NULL DEFAULT 0,
  closed_by CHAR(36) NULL,
  closed_at DATETIME(3) NULL,
  expected_cash INT NULL,
  counted_cash INT NULL,
  notes VARCHAR(200) NOT NULL DEFAULT '',
  INDEX idx_cash_open (tenant_id,closed_at),
  FOREIGN KEY (tenant_id) REFERENCES tenants(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
CREATE TABLE IF NOT EXISTS receipts (
  tenant_id INT UNSIGNED NOT NULL,
  branch_id CHAR(36) NULL,
  id CHAR(36) PRIMARY KEY,
  prefix VARCHAR(10) NOT NULL DEFAULT '',
  number INT UNSIGNED NOT NULL,
  order_id CHAR(36) NULL,
  session_id CHAR(36) NULL,
  subtotal INT UNSIGNED NOT NULL,
  tip INT UNSIGNED NOT NULL DEFAULT 0,
  total INT UNSIGNED NOT NULL,
  cashier_id CHAR(36) NOT NULL,
  created_at DATETIME(3) NOT NULL,
  voided_at DATETIME(3) NULL,
  voided_by CHAR(36) NULL,
  void_reason VARCHAR(160) NOT NULL DEFAULT '',
  tab_id CHAR(36) NULL,
  items_json TEXT NULL,
  UNIQUE KEY uq_receipt_number (tenant_id, prefix, number),
  INDEX idx_receipts_tab (tab_id),
  INDEX idx_receipts_session (session_id),
  INDEX idx_receipts_order (order_id),
  INDEX idx_receipts_created (tenant_id,created_at),
  FOREIGN KEY (tenant_id) REFERENCES tenants(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
CREATE TABLE IF NOT EXISTS receipt_payments (
  id CHAR(36) PRIMARY KEY,
  receipt_id CHAR(36) NOT NULL,
  method VARCHAR(20) NOT NULL,
  amount INT UNSIGNED NOT NULL,
  reference VARCHAR(40) NOT NULL DEFAULT '',
  cash_received INT UNSIGNED NULL,
  by_courier BOOLEAN NOT NULL DEFAULT FALSE,
  courier_id CHAR(36) NULL,
  settlement_id CHAR(36) NULL,
  FOREIGN KEY (receipt_id) REFERENCES receipts(id) ON DELETE CASCADE,
  INDEX idx_rp_courier (courier_id, settlement_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
CREATE TABLE IF NOT EXISTS table_tabs (
  tenant_id INT UNSIGNED NOT NULL,
  branch_id CHAR(36) NULL,
  id CHAR(36) PRIMARY KEY,
  table_number VARCHAR(10) NOT NULL,
  open_key VARCHAR(60) NULL,
  waiter_id CHAR(36) NULL,
  guests TINYINT UNSIGNED NULL,
  extra_tables VARCHAR(60) NOT NULL DEFAULT '',
  status ENUM('open','bill','closed','cancelled','merged') NOT NULL DEFAULT 'open',
  opened_at DATETIME(3) NOT NULL,
  bill_at DATETIME(3) NULL,
  closed_at DATETIME(3) NULL,
  UNIQUE KEY uq_tabs_open (tenant_id, open_key),
  INDEX idx_tabs_status (tenant_id,status, opened_at),
  FOREIGN KEY (tenant_id) REFERENCES tenants(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
CREATE TABLE IF NOT EXISTS kitchen_alerts (
  tenant_id INT UNSIGNED NOT NULL,
  branch_id CHAR(36) NULL,
  id CHAR(36) PRIMARY KEY,
  item_id VARCHAR(100) NULL,
  label VARCHAR(120) NOT NULL,
  note VARCHAR(200) NOT NULL DEFAULT '',
  created_by CHAR(36) NULL,
  created_at DATETIME(3) NOT NULL,
  seen_at DATETIME(3) NULL,
  seen_by CHAR(36) NULL,
  INDEX idx_kitchen_alerts (tenant_id,seen_at, created_at),
  FOREIGN KEY (tenant_id) REFERENCES tenants(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS einvoices (
  tenant_id INT UNSIGNED NOT NULL,
  id CHAR(36) PRIMARY KEY,
  receipt_id CHAR(36) NOT NULL,
  reference VARCHAR(40) NOT NULL,
  status VARCHAR(12) NOT NULL DEFAULT 'pending',
  payload MEDIUMTEXT NOT NULL,
  environment VARCHAR(12) NOT NULL DEFAULT 'sandbox',
  customer_name VARCHAR(120) NOT NULL DEFAULT '',
  number VARCHAR(30) NULL,
  cufe VARCHAR(120) NULL,
  qr_url VARCHAR(500) NULL,
  public_url VARCHAR(500) NULL,
  last_error VARCHAR(500) NOT NULL DEFAULT '',
  attempts INT UNSIGNED NOT NULL DEFAULT 0,
  next_try_at DATETIME(3) NOT NULL,
  created_at DATETIME(3) NOT NULL,
  issued_at DATETIME(3) NULL,
  void_reason VARCHAR(160) NULL,
  credit_status VARCHAR(12) NULL,
  credit_number VARCHAR(30) NULL,
  credit_cufe VARCHAR(120) NULL,
  credit_error VARCHAR(500) NOT NULL DEFAULT '',
  credit_attempts INT UNSIGNED NOT NULL DEFAULT 0,
  credit_at DATETIME(3) NULL,
  UNIQUE KEY uq_einvoices_receipt (receipt_id),
  INDEX idx_einvoices_due (tenant_id,status, next_try_at),
  FOREIGN KEY (tenant_id) REFERENCES tenants(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS pricing_log (
  id CHAR(36) PRIMARY KEY,
  changed_by CHAR(36) NOT NULL,
  changed_at DATETIME(3) NOT NULL,
  before_json MEDIUMTEXT NOT NULL,
  after_json MEDIUMTEXT NOT NULL,
  INDEX idx_pricing_log (changed_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
CREATE TABLE IF NOT EXISTS courier_settlements (
  tenant_id INT UNSIGNED NOT NULL,
  id CHAR(36) PRIMARY KEY,
  courier_id CHAR(36) NOT NULL,
  session_id CHAR(36) NULL,
  amount INT UNSIGNED NOT NULL,
  created_by CHAR(36) NOT NULL,
  created_at DATETIME(3) NOT NULL,
  INDEX idx_cs_session (session_id),
  FOREIGN KEY (tenant_id) REFERENCES tenants(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;


CREATE TABLE IF NOT EXISTS identities (provider ENUM('google','facebook','apple') NOT NULL, subject VARCHAR(190) NOT NULL, user_id CHAR(36) NOT NULL, created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP, PRIMARY KEY (provider,subject), FOREIGN KEY (user_id) REFERENCES accounts(id) ON DELETE CASCADE) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
CREATE TABLE IF NOT EXISTS platform_settings (`key` VARCHAR(60) PRIMARY KEY, value MEDIUMTEXT NULL) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
CREATE TABLE IF NOT EXISTS audit_log (id BIGINT UNSIGNED PRIMARY KEY AUTO_INCREMENT, tenant_ref INT UNSIGNED NULL, user_id CHAR(36) NULL, action VARCHAR(60) NOT NULL, detail VARCHAR(500) NOT NULL DEFAULT '', at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3), INDEX idx_audit (tenant_ref, at)) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
CREATE TABLE IF NOT EXISTS leads (id CHAR(36) PRIMARY KEY, kind VARCHAR(20) NOT NULL, name VARCHAR(80) NOT NULL, contact VARCHAR(120) NOT NULL, restaurant VARCHAR(80) NOT NULL DEFAULT '', country CHAR(2) NOT NULL DEFAULT 'CO', lang CHAR(2) NOT NULL DEFAULT 'es', message VARCHAR(1000) NOT NULL DEFAULT '', status ENUM('new','contacted','won','lost') NOT NULL DEFAULT 'new', created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3), INDEX idx_leads (status, created_at)) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
CREATE TABLE IF NOT EXISTS branches (tenant_id INT UNSIGNED NOT NULL, id CHAR(36) NOT NULL PRIMARY KEY, name VARCHAR(60) NOT NULL, address VARCHAR(120) NOT NULL DEFAULT '', whatsapp VARCHAR(15) NOT NULL DEFAULT '', active BOOLEAN NOT NULL DEFAULT TRUE, sort INT NOT NULL DEFAULT 0, INDEX idx_branches (tenant_id, sort), FOREIGN KEY (tenant_id) REFERENCES tenants(id) ON DELETE CASCADE) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
CREATE TABLE IF NOT EXISTS categories (tenant_id INT UNSIGNED NOT NULL, id VARCHAR(80) NOT NULL, name VARCHAR(60) NOT NULL, note VARCHAR(160) NULL, img VARCHAR(500) NULL, visible BOOLEAN NOT NULL DEFAULT TRUE, sort INT NOT NULL DEFAULT 0, i18n JSON NULL, PRIMARY KEY (tenant_id,id), FOREIGN KEY (tenant_id) REFERENCES tenants(id) ON DELETE CASCADE) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
CREATE TABLE IF NOT EXISTS media (tenant_id INT UNSIGNED NOT NULL, id CHAR(24) NOT NULL, type VARCHAR(40) NOT NULL, bytes LONGBLOB NOT NULL, size INT UNSIGNED NOT NULL, created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP, PRIMARY KEY (tenant_id,id), FOREIGN KEY (tenant_id) REFERENCES tenants(id) ON DELETE CASCADE) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
-- Fotos propias de MenuYApp (pantalla de ingreso), subidas en el Súper Admin.
CREATE TABLE IF NOT EXISTS platform_media (id CHAR(24) PRIMARY KEY, type VARCHAR(40) NOT NULL, bytes LONGBLOB NOT NULL, size INT UNSIGNED NOT NULL, created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
INSERT IGNORE INTO schema_version(version) VALUES (1);

-- Bitácora detallada: quién, desde dónde, con qué equipo y qué cambió. Cada registro queda encadenado al anterior.
ALTER TABLE audit_log
  ADD COLUMN IF NOT EXISTS who VARCHAR(80) NOT NULL DEFAULT '', ADD COLUMN IF NOT EXISTS role VARCHAR(20) NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS ref VARCHAR(120) NOT NULL DEFAULT '', ADD COLUMN IF NOT EXISTS changes TEXT NULL, ADD COLUMN IF NOT EXISTS op CHAR(12) NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS ip VARCHAR(45) NOT NULL DEFAULT '', ADD COLUMN IF NOT EXISTS country CHAR(2) NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS device VARCHAR(60) NOT NULL DEFAULT '', ADD COLUMN IF NOT EXISTS os VARCHAR(30) NOT NULL DEFAULT '', ADD COLUMN IF NOT EXISTS browser VARCHAR(30) NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS seal_no BIGINT UNSIGNED NULL, ADD COLUMN IF NOT EXISTS prev CHAR(64) NULL, ADD COLUMN IF NOT EXISTS hash CHAR(64) NULL,
  ADD UNIQUE INDEX IF NOT EXISTS uq_audit_seal (seal_no), ADD INDEX IF NOT EXISTS idx_audit_at (at), ADD INDEX IF NOT EXISTS idx_audit_op (op), ADD INDEX IF NOT EXISTS idx_audit_action (action, at);
-- Visitas sin cookies: `visitor` cambia cada día. La dirección de internet se borra sola a los 30 días.
CREATE TABLE IF NOT EXISTS visits (
  id BIGINT UNSIGNED PRIMARY KEY AUTO_INCREMENT,
  at DATETIME(3) NOT NULL, last_at DATETIME(3) NOT NULL,
  tenant_ref INT UNSIGNED NULL, kind ENUM('web','menu','demo','panel') NOT NULL, visitor CHAR(16) NOT NULL,
  path VARCHAR(120) NOT NULL DEFAULT '', pages SMALLINT UNSIGNED NOT NULL DEFAULT 1,
  country CHAR(2) NOT NULL DEFAULT '', city VARCHAR(60) NOT NULL DEFAULT '',
  form VARCHAR(10) NOT NULL DEFAULT '', device VARCHAR(60) NOT NULL DEFAULT '', os VARCHAR(30) NOT NULL DEFAULT '', browser VARCHAR(30) NOT NULL DEFAULT '',
  screen VARCHAR(12) NOT NULL DEFAULT '', lang CHAR(2) NOT NULL DEFAULT '', source VARCHAR(60) NOT NULL DEFAULT '',
  INDEX idx_visits_at (at), INDEX idx_visits_tenant (tenant_ref, at), INDEX idx_visits_country (country, at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
-- Seguridad de las cuentas: sesiones con su equipo, bloqueo y segundo paso.
ALTER TABLE sessions
  ADD COLUMN IF NOT EXISTS created_at DATETIME NULL, ADD COLUMN IF NOT EXISTS last_seen DATETIME NULL, ADD COLUMN IF NOT EXISTS ip VARCHAR(45) NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS country CHAR(2) NOT NULL DEFAULT '', ADD COLUMN IF NOT EXISTS device VARCHAR(100) NOT NULL DEFAULT '';
ALTER TABLE accounts ADD COLUMN IF NOT EXISTS blocked BOOLEAN NOT NULL DEFAULT FALSE, ADD COLUMN IF NOT EXISTS totp VARCHAR(255) NULL, ADD COLUMN IF NOT EXISTS totp_next VARCHAR(255) NULL, ADD COLUMN IF NOT EXISTS totp_codes TEXT NULL;
ALTER TABLE visits ADD COLUMN IF NOT EXISTS ip VARCHAR(45) NOT NULL DEFAULT '';
-- Comisión por platos pedidos (apagada de fábrica). Una línea fija por pedido y otra de devolución si se cancela; cada mes se cierra en un corte.
CREATE TABLE IF NOT EXISTS commission_cuts (
  tenant_id INT UNSIGNED NOT NULL, id CHAR(36) PRIMARY KEY, period CHAR(7) NOT NULL, orders INT NOT NULL, dishes INT NOT NULL, base BIGINT NOT NULL, amount BIGINT NOT NULL,
  status ENUM('pending','paid','waived') NOT NULL DEFAULT 'pending', created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3), paid_at DATETIME(3) NULL,
  UNIQUE KEY uq_cut (tenant_id, period), FOREIGN KEY (tenant_id) REFERENCES tenants(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
CREATE TABLE IF NOT EXISTS commissions (
  id BIGINT UNSIGNED PRIMARY KEY AUTO_INCREMENT, tenant_id INT UNSIGNED NOT NULL, order_id CHAR(36) NOT NULL, kind ENUM('charge','refund') NOT NULL, at DATETIME(3) NOT NULL, code VARCHAR(12) NOT NULL DEFAULT '',
  dishes INT NOT NULL, base BIGINT NOT NULL, rule ENUM('percent','dish') NOT NULL, rate INT UNSIGNED NOT NULL, amount BIGINT NOT NULL, cut_id CHAR(36) NULL,
  UNIQUE KEY uq_commission (tenant_id, order_id, kind), INDEX idx_commission_cut (tenant_id, cut_id, at), FOREIGN KEY (tenant_id) REFERENCES tenants(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
-- Perfil de cada persona en «Mi cuenta» (la foto es pequeña y va dentro del registro).
ALTER TABLE accounts ADD COLUMN IF NOT EXISTS phone VARCHAR(24) NOT NULL DEFAULT '', ADD COLUMN IF NOT EXISTS photo MEDIUMTEXT NULL;
-- Bre-B as a payment method of the subscription.
ALTER TABLE payments MODIFY method ENUM('wompi','nequi','bancolombia','daviplata','efectivo','transferencia','promocion','breb') NOT NULL;
-- Orders the diner paid in the restaurant's own Wompi.
ALTER TABLE orders ADD COLUMN IF NOT EXISTS online_paid_at DATETIME(3) NULL, ADD COLUMN IF NOT EXISTS online_ref VARCHAR(100) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NULL;
-- Captura del comprobante de cada pago por transferencia y su revisión. La captura se borra sola a los 12 meses.
ALTER TABLE payments ADD COLUMN IF NOT EXISTS review VARCHAR(12) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '', ADD COLUMN IF NOT EXISTS review_note VARCHAR(300) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS proof_via VARCHAR(10) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '', ADD COLUMN IF NOT EXISTS proof_at DATETIME(3) NULL;
CREATE TABLE IF NOT EXISTS payment_proofs (tenant_id INT UNSIGNED NOT NULL, payment_id CHAR(36) NOT NULL PRIMARY KEY, type VARCHAR(20) NOT NULL, bytes MEDIUMBLOB NOT NULL, created_at DATETIME NOT NULL, INDEX idx_proof_at (created_at), INDEX (tenant_id), FOREIGN KEY (tenant_id) REFERENCES tenants(id) ON DELETE CASCADE) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
-- Anular un pago mal registrado o devolver dinero. La fila nunca se borra: conserva su número, el motivo y quién lo hizo. `undo_json` guarda cómo estaba el servicio antes del pago.
ALTER TABLE payments MODIFY status ENUM('pending','paid','failed','voided','refunded') NOT NULL DEFAULT 'pending';
ALTER TABLE payments ADD COLUMN IF NOT EXISTS refunded INT UNSIGNED NOT NULL DEFAULT 0, ADD COLUMN IF NOT EXISTS reversed_at DATETIME(3) NULL, ADD COLUMN IF NOT EXISTS reversed_by CHAR(36) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NULL,
  ADD COLUMN IF NOT EXISTS reverse_note VARCHAR(300) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '', ADD COLUMN IF NOT EXISTS refund_via VARCHAR(20) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '', ADD COLUMN IF NOT EXISTS refund_ref VARCHAR(80) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS undo_json TEXT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NULL;
-- Datos de prueba del Súper Admin: se reconocen por esta marca y se borran sin tocar nada real.
ALTER TABLE tenants ADD COLUMN IF NOT EXISTS is_test BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE leads ADD COLUMN IF NOT EXISTS is_test BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE visits ADD COLUMN IF NOT EXISTS is_test BOOLEAN NOT NULL DEFAULT FALSE;

-- Clave temporal creada por el Súper Admin: hasta cuándo sirve. Vacío = contraseña normal.
ALTER TABLE accounts ADD COLUMN IF NOT EXISTS temp_until DATETIME NULL;

-- Las demos de las plantillas creadas antes de tener todas las fotos toman la suya. Solo las demos y solo si falta.
UPDATE menu_items m JOIN tenants t ON t.id=m.tenant_id SET m.img=CONCAT('/t/d/',t.template,'-',m.id,'.webp') WHERE t.is_demo=1 AND t.slug=CONCAT('demo-',t.template) AND m.img IS NULL;
