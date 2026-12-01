export interface TableMealGuest {
    regular_count: number;
    vegetarian_count: number;
    vegan_count: number;
    dish_notes: string | null;
}

export function getTableMealSummary(guests: TableMealGuest[]) {
    return guests.reduce((summary, guest) => {
        summary.regular += guest.regular_count ?? 0;
        summary.vegetarian += guest.vegetarian_count ?? 0;
        summary.vegan += guest.vegan_count ?? 0;
        const note = guest.dish_notes?.trim();
        if (note) summary.notes.push(note);
        return summary;
    }, { regular: 0, vegetarian: 0, vegan: 0, notes: [] as string[] });
}