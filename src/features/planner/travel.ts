/** Decorative only. A note's own photos always take precedence. */
export function isTravel(title:string):boolean {
  return /поездк|перел[её]т|путешеств|авиабилет|отпуск|белград|серби[яюи]|✈|flight|travel|vacation|road trip/i.test(title);
}
