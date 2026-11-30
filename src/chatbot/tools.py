"""LangGraph tools for read-only product discovery in MongoDB."""

from __future__ import annotations

import json
from typing import Literal, Optional

from langchain_core.tools import tool
from pydantic import BaseModel, Field

from src.database import read_only_find_products
from src.utils.mongo import build_product_query, format_product_document


class ProductSearchInput(BaseModel):
    """Structured search filters extracted from a customer's natural language query."""

    category: Optional[Literal["men", "women", "kids"]] = Field(
        default=None,
        description="Target department: 'men', 'women', or 'kids'. Omit if not specified.",
    )
    min_price: Optional[int] = Field(
        default=None,
        ge=0,
        description="Minimum product price (inclusive).",
    )
    max_price: Optional[int] = Field(
        default=None,
        ge=0,
        description="Maximum product price (inclusive), e.g., for 'under 1000'.",
    )
    color: Optional[str] = Field(
        default=None,
        description="Color name such as 'Blue', 'Black', 'White', 'Red'.",
    )
    size: Optional[str] = Field(
        default=None,
        description="Clothing size such as 'XS', 'S', 'M', 'L', 'XL', or 'One Size'.",
    )
    keyword: Optional[str] = Field(
        default=None,
        description="Product type or attribute keyword (e.g., 'kurti', 'jeans', 't-shirt', 'cotton', 'summer').",
    )
    limit: int = Field(
        default=6,
        ge=1,
        le=15,
        description="Maximum number of matching products to return.",
    )


@tool("search_products", args_schema=ProductSearchInput)
def search_products(
    category: Optional[str] = None,
    min_price: Optional[int] = None,
    max_price: Optional[int] = None,
    color: Optional[str] = None,
    size: Optional[str] = None,
    keyword: Optional[str] = None,
    limit: int = 6,
) -> str:
    """Search the store's clothing catalog using read-only MongoDB filters."""
    query = build_product_query(
        category=category,
        min_price=min_price,
        max_price=max_price,
        color=color,
        size=size,
        keyword=keyword,
    )
    raw_docs = read_only_find_products(query, limit=limit)
    products = [format_product_document(doc) for doc in raw_docs]
    return json.dumps(products, ensure_ascii=False)