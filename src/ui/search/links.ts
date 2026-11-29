/** Where "find this book" links go: the add box at the top of Library. */
export const findBookLink = (text: string) => `/library?find=${encodeURIComponent(text)}`
