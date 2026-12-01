"""Store MongoDB collections reusing the shared MongoClient from src.database."""

from src.config import settings
from src.database import get_mongo_client

client = get_mongo_client()
db = client[settings.mongodb_db_name]

users_collection = db["users"]
products_collection = db["products"]
orders_collection = db["orders"]
cart_collection = db["cart"]


def ensure_indexes() -> None:
    """Create unique indexes for user accounts idempotently."""
    users_collection.create_index("email", unique=True)
    users_collection.create_index("username", unique=True)
