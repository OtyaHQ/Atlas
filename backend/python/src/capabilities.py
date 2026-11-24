CAPABILITIES = {
    "product": "Opoint",
    "paymentsEnabled": False,
    "providerExecutionEnabled": False,
    "aiAssistantEnabled": False,
    "salesPostingEnabled": True,
    "journalPostingEnabled": True,
    "cashMovementEnabled": True,
    "openingStockEnabled": True,
    "agencyOperationsEnabled": False,
    "billPaymentsEnabled": False,
    "airtimeAndDataEnabled": False,
    "efrisSubmissionEnabled": False,
    "notice": (
        "Financial provider execution remains disabled pending security, "
        "provider and compliance release gates."
    ),
}


def capabilities_payload(request_id: str) -> dict[str, object]:
    return {**CAPABILITIES, "requestId": request_id}
