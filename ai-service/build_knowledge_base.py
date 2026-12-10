
from app.rag import build_vector_store

if __name__ == "__main__":

    print("\nBuilding LogiPilot AI Knowledge Base...\n")

    result = build_vector_store()

    print("\nKnowledge Base Created Successfully!")

    for key, value in result.items():
        print(f"{key}: {value}")
