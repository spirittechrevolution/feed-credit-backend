-- Base de données principale (créée automatiquement via POSTGRES_DB)
-- Ce fichier crée une base séparée pour Keycloak

CREATE DATABASE keycloak
    WITH OWNER = credit_user
    ENCODING = 'UTF8';
