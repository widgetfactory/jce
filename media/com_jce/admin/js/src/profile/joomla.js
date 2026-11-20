var Joomla = window.Joomla || {};

// values that are always submitted, as they are not params data
const alwaysSubmit = ['jform[rows]', 'jform[plugins]'];

const hasAssignment = (form) => ['#jform_types', '#jform_users_select'].some((selector) => {
    const select = form.querySelector(selector);

    return select && Array.from(select.selectedOptions).some((option) => option.value !== '');
});

Joomla.submitbutton = (task) => {
    const form = document.getElementById('application-form');
    form.task.value = task;

    // Fetch all relevant elements at once using a combined selector
    const selectors = ['#profile-features', '#profile-editor', '#profile-plugins']
        .map(id => `${id} input[name], ${id} select[name], ${id} textarea[name]`)
        .join(', ');

    const inputElements = Array.from(form.querySelectorAll(selectors));

    // Determine action based on the task
    const isCancel = task === 'profile.cancel';

    // run required field validation before submitting
    if (!isCancel && document.formvalidator && !document.formvalidator.isValid(form)) {
        return;
    }

    // a profile must be assigned to at least one user group or user
    if (!isCancel && !hasAssignment(form)) {
        Joomla.renderMessages({ error: [Joomla.Text._('WF_PROFILES_ASSIGNMENT_REQUIRED')] });
        return;
    }

    // Apply disable condition based on task or edited state
    inputElements.forEach(input => {
        if (alwaysSubmit.includes(input.name)) {
            input.disabled = isCancel;
            return;
        }

        input.disabled = isCancel || !input.classList.contains('isdirty');
    });

    try {
        Joomla.submitform(task, form);
    } catch (e) {
        // error
    }
};