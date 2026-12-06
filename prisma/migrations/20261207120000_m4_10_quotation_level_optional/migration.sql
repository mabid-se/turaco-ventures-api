-- M4-10: the API stops using the quotation level. The column and its values
-- stay (owner Q2 B: never delete data for good); new rows leave it empty.
ALTER TABLE "quotation" ALTER COLUMN "level" DROP NOT NULL;
