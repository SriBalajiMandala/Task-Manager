from motor.motor_asyncio import AsyncIOMotorClient, AsyncIOMotorDatabase

from config import settings


client = AsyncIOMotorClient(settings.mongodb_uri)
db: AsyncIOMotorDatabase = client[settings.mongodb_db_name]


async def ping_database() -> None:
    await client.admin.command("ping")


async def close_database() -> None:
    client.close()
