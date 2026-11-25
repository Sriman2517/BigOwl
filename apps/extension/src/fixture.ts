export const demoSource = `#include <vector>
using namespace std;

bool hasDuplicate(const vector<int>& values) {
    for (int i = 0; i < values.size(); ++i) {
        for (int j = i + 1; j < values.size(); ++j) {
            if (values[i] == values[j]) return true;
        }
    }
    return false;
}`;

export const demoContext = 'Return true if any value appears more than once in an integer array.';
