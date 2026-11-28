from hashlib import scrypt
from hmac import compare_digest
from secrets import token_bytes

COST = {"n": 2**15, "r": 8, "p": 1, "maxmem": 64 * 1024 * 1024}


def password_hash(password, salt=None):
    salt = salt or token_bytes(16)
    digest = scrypt(password.encode("utf8"), salt=salt, **COST)
    return salt.hex() + ":" + digest.hex()


DUMMY_PASSWORD = password_hash("Timing equalization value")


def valid_password(password, stored):
    salt, _ = stored.split(":", 1)
    return compare_digest(password_hash(password, bytes.fromhex(salt)), stored)
