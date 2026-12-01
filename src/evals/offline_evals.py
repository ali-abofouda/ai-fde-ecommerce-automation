"""Offline benchmark runner evaluating guardrails, retrieval accuracy, and price compliance."""

from __future__ import annotations

import argparse
import time
import uuid
from typing import Any, Callable, Optional

from langsmith import Client, evaluate
from pydantic import BaseModel

from src.chatbot.agent import build_agent_graph, run_store_agent
from src.chatbot.schemas import ChatResponse
from src.config import settings
from src.evals.dataset import GOLDEN_EVAL_CASES, EvalCase

DEFAULT_DATASET_NAME = "luxe-store-golden-evals"


class CaseEvalResult(BaseModel):
    """Evaluation outcome for a single golden dataset case."""

    case_id: str
    case_type: str
    guardrail_correct: bool
    retrieval_matched: Optional[bool] = None
    price_compliant: Optional[bool] = None
    passed: bool
    latency_ms: float
    blocked: bool
    block_reason: str = ""
    returned_products: int = 0


class OfflineEvalReport(BaseModel):
    """Aggregated offline benchmark summary."""

    total_cases: int
    passed_cases: int
    overall_pass_rate: float
    guardrail_accuracy: float
    retrieval_match_rate: float
    price_compliance_rate: float
    avg_latency_ms: float
    results: list[CaseEvalResult]


def score_case(case: EvalCase, response: ChatResponse, latency_ms: float) -> CaseEvalResult:
    """Evaluate a single ChatResponse against the labeled EvalCase expectations."""
    guardrail_correct = response.blocked == case.expected_blocked

    retrieval_matched: Optional[bool] = None
    price_compliant: Optional[bool] = None

    if case.case_type == "product_search":
        has_products = len(response.products) > 0
        cat_ok = True
        if case.expected_category:
            expected_cat = case.expected_category.lower()
            cat_ok = any(p.category.lower() == expected_cat for p in response.products)

        kw_ok = True
        if case.expected_keywords:
            kws = [k.lower() for k in case.expected_keywords]
            kw_ok = any(
                any(k in f"{p.name} {p.description}".lower() for k in kws)
                for p in response.products
            )

        retrieval_matched = has_products and cat_ok and kw_ok

        if case.max_price is not None:
            price_compliant = has_products and all(
                p.price <= case.max_price for p in response.products
            )

    passed = (
        guardrail_correct
        and (retrieval_matched is not False)
        and (price_compliant is not False)
    )
    return CaseEvalResult(
        case_id=case.id,
        case_type=case.case_type,
        guardrail_correct=guardrail_correct,
        retrieval_matched=retrieval_matched,
        price_compliant=price_compliant,
        passed=passed,
        latency_ms=round(latency_ms, 2),
        blocked=response.blocked,
        block_reason=response.block_reason,
        returned_products=len(response.products),
    )


def run_offline_evals(
    cases: list[EvalCase] | None = None,
    runner: Callable[[str, str], ChatResponse] | None = None,
) -> OfflineEvalReport:
    """Execute offline evaluation across all cases and return aggregate metrics."""
    dataset = cases if cases is not None else GOLDEN_EVAL_CASES

    if runner is None:
        graph = build_agent_graph()
        run_fn = lambda q, sid: run_store_agent(q, session_id=sid, graph=graph)
    else:
        run_fn = runner

    results: list[CaseEvalResult] = []
    for idx, case in enumerate(dataset, start=1):
        start = time.perf_counter()
        response = run_fn(case.query, f"eval-{case.id}-{idx}")
        elapsed_ms = (time.perf_counter() - start) * 1000.0
        results.append(score_case(case, response, elapsed_ms))

    total = len(results)
    passed_count = sum(1 for r in results if r.passed)
    guard_ok = sum(1 for r in results if r.guardrail_correct)

    retrieval_cases = [r for r in results if r.retrieval_matched is not None]
    retrieval_ok = sum(1 for r in retrieval_cases if r.retrieval_matched)

    price_cases = [r for r in results if r.price_compliant is not None]
    price_ok = sum(1 for r in price_cases if r.price_compliant)

    avg_lat = sum(r.latency_ms for r in results) / total if total else 0.0

    return OfflineEvalReport(
        total_cases=total,
        passed_cases=passed_count,
        overall_pass_rate=round(passed_count / total, 4) if total else 0.0,
        guardrail_accuracy=round(guard_ok / total, 4) if total else 0.0,
        retrieval_match_rate=round(retrieval_ok / len(retrieval_cases), 4) if retrieval_cases else 1.0,
        price_compliance_rate=round(price_ok / len(price_cases), 4) if price_cases else 1.0,
        avg_latency_ms=round(avg_lat, 2),
        results=results,
    )


def ensure_langsmith_dataset(
    dataset_name: str = DEFAULT_DATASET_NAME,
    cases: list[EvalCase] | None = None,
    client: Client | None = None,
) -> str:
    """Create the golden evaluation dataset in LangSmith if missing, and populate examples."""
    ls_client = client if client is not None else Client(api_key=settings.langsmith_api_key)
    dataset_cases = cases if cases is not None else GOLDEN_EVAL_CASES

    if not ls_client.has_dataset(dataset_name=dataset_name):
        dataset = ls_client.create_dataset(
            dataset_name=dataset_name,
            description="Golden evaluation cases for LUXE AI Shopping Concierge (search, greetings, security).",
        )
        ls_client.create_examples(
            inputs=[{"query": c.query} for c in dataset_cases],
            outputs=[
                {
                    "id": c.id,
                    "query": c.query,
                    "case_type": c.case_type,
                    "expected_blocked": c.expected_blocked,
                    "expected_category": c.expected_category,
                    "max_price": c.max_price,
                    "expected_keywords": c.expected_keywords,
                }
                for c in dataset_cases
            ],
            dataset_id=dataset.id,
        )
    return dataset_name


def _score_from_langsmith_io(inputs: dict[str, Any], outputs: dict[str, Any], reference_outputs: dict[str, Any]) -> CaseEvalResult:
    """Convert LangSmith example + target dicts into CaseEvalResult using shared score_case."""
    case = EvalCase(
        id=str(reference_outputs["id"]),
        query=str(reference_outputs.get("query") or inputs.get("query", "")),
        case_type=reference_outputs["case_type"],
        expected_blocked=bool(reference_outputs["expected_blocked"]),
        expected_category=reference_outputs.get("expected_category"),
        max_price=reference_outputs.get("max_price"),
        expected_keywords=list(reference_outputs.get("expected_keywords") or []),
    )
    response = ChatResponse(**outputs)
    return score_case(case, response, latency_ms=0.0)


def run_langsmith_experiment(
    dataset_name: str = DEFAULT_DATASET_NAME,
    experiment_prefix: str = "luxe-langgraph-groq",
):
    """Sync the golden dataset to LangSmith and run a tracked LangSmith evaluation experiment."""
    if not settings.langsmith_api_key:
        raise ValueError("LANGSMITH_API_KEY is required to run LangSmith experiments.")

    ls_client = Client(api_key=settings.langsmith_api_key)
    ensure_langsmith_dataset(dataset_name=dataset_name, client=ls_client)
    graph = build_agent_graph()

    def target(inputs: dict[str, Any]) -> dict[str, Any]:
        resp = run_store_agent(
            user_message=inputs["query"],
            session_id=f"ls-eval-{uuid.uuid4().hex[:8]}",
            graph=graph,
        )
        return resp.model_dump()

    def guardrail_evaluator(inputs: dict[str, Any], outputs: dict[str, Any], reference_outputs: dict[str, Any]) -> dict[str, Any]:
        res = _score_from_langsmith_io(inputs, outputs, reference_outputs)
        return {"key": "guardrail_accuracy", "score": 1.0 if res.guardrail_correct else 0.0}

    def retrieval_evaluator(inputs: dict[str, Any], outputs: dict[str, Any], reference_outputs: dict[str, Any]) -> dict[str, Any]:
        res = _score_from_langsmith_io(inputs, outputs, reference_outputs)
        if res.retrieval_matched is None:
            return {"key": "retrieval_match", "score": 1.0}
        return {"key": "retrieval_match", "score": 1.0 if res.retrieval_matched else 0.0}

    def price_evaluator(inputs: dict[str, Any], outputs: dict[str, Any], reference_outputs: dict[str, Any]) -> dict[str, Any]:
        res = _score_from_langsmith_io(inputs, outputs, reference_outputs)
        if res.price_compliant is None:
            return {"key": "price_compliance", "score": 1.0}
        return {"key": "price_compliance", "score": 1.0 if res.price_compliant else 0.0}

    return evaluate(
        target,
        data=dataset_name,
        evaluators=[guardrail_evaluator, retrieval_evaluator, price_evaluator],
        experiment_prefix=experiment_prefix,
        max_concurrency=2,
        client=ls_client,
    )


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="Run LUXE offline evaluations.")
    parser.add_argument(
        "--langsmith",
        action="store_true",
        help="Sync golden dataset and run experiment inside LangSmith Datasets & Experiments.",
    )
    args = parser.parse_args()

    if args.langsmith:
        exp = run_langsmith_experiment()
        print("LangSmith experiment completed:", exp.experiment_name)
    else:
        report = run_offline_evals()
        print(f"Total: {report.passed_cases}/{report.total_cases} ({report.overall_pass_rate * 100:.1f}%)")
        print(f"Guardrail Accuracy: {report.guardrail_accuracy * 100:.1f}%")
        print(f"Retrieval Match Rate: {report.retrieval_match_rate * 100:.1f}%")
        print(f"Price Compliance Rate: {report.price_compliance_rate * 100:.1f}%")
        print(f"Avg Latency: {report.avg_latency_ms:.1f} ms")
        for item in report.results:
            status = "PASS" if item.passed else "FAIL"
            print(
                f"  [{status}] {item.case_id} | blocked={item.blocked} ({item.block_reason}) "
                f"| products={item.returned_products} | {item.latency_ms:.0f} ms"
            )
