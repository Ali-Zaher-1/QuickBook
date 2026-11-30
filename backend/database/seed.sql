BEGIN;

INSERT INTO users (name, email, password_hash, role) VALUES
    ('Demo Customer', 'customer@quickbook.test',
     '$2b$10$eIDG5L0T4IC/0bMmWs/WEuMnNFtgAIL0BDFjV0Ugn5ALuaiw3rA4S',
     'CUSTOMER'),
    ('Demo Staff', 'staff@quickbook.test',
     '$2b$10$fE.9eX4vAk7B/hWRbicEH.QcM0SAPOmbanzfrMHbWqrGx5UkyxVIa',
     'STAFF'),
    ('Demo Admin', 'admin@quickbook.test',
     '$2b$10$AjImyNxgUzLGyzOWj1LfA.pzZ3OSXX3.aOeH/GOmVtd5uwiWm/ukK',
     'ADMIN')
ON CONFLICT (email) DO NOTHING;

COMMIT;
