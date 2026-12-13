Bug 1
Problem: Middleware order
Diagnosis: Middleware functions run after route handlers.
Fix: Move middleware functions before route handlers.
Verification:
AI Used? Yes
If yes, how did AI help? Confirm my evaluation and solution of the bug.

Bug 2
Problem: when route "/api/courses" is called, the JSON packet { message: "Unable to load courses" } is returned
Diagnosis: The MongoDB method find is being called syncronously which generates an error.
Fix: Change call to asynchronous.
Verification: When call made an array is returned.
AI Used? No
If yes, how did AI help?

Bug 3
Problem: Although this particular line of code works, there could be problems because the find method always returns an array even if no document was found.
Diagnosis: Replace method with findById.
Fix: Replace method with findById.
Verification: When the call is made a single object is returned.
AI Used? Yes
If yes, how did AI help? Provide information about Mongoose's findById method.

Bug 4
Problem: when route "/api/course/Full%20Stack%20JavaScript" is called, the JSON packet returned is null.
Diagnosis: The parameter used in the database method is the wrong reference.
Fix: replace "courseName" with "title"
Verification: The document corresponding to that course is now returned.
AI Used? No
If yes, how did AI help?

Bug 5
Problem: Validation is incorrect/incomplete
Diagnosis: Units validation allows for documents with 7, 8, or 9 units while the limit is 6. "Catch" provides only for generic error. No duplicate check.
Fix: Correct validation blocks and update catch errors.
Verification: Verified that duplicate or records with invalid unit values are not created.
AI Used? Yes
If yes, how did AI help? Compare options for duplicate reord validation.
