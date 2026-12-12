export interface Paginated<Item>
{
    data:  Item[];
    total: number;
    page:  number;
    limit: number;
}
